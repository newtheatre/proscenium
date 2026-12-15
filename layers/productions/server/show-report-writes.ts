// Show reports (part 3): starting one, timings, the summary and notes. Every write is claimed on the
// report still being a draft, so nothing changes once it is submitted; after that, only addenda.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { inAccountScope } from '#kit/accounts'
import { listTerms } from '#modules/core'
import { DEPARTMENT_VOCABULARY } from '../shared/productions'
import { MAX_ACTS, REPEATED_KINDS, TYPED_TIMING_KINDS } from '../shared/show-reports'
import type { ReportPerformance, TimingKind } from '../shared/show-reports'
import { reportOf } from './show-reports'

const TEXT = 2000 // not-policy: the column's bound, as part 2 sets it
const DRAFT = (performanceId: string) => sql`(SELECT id FROM productions_show_reports WHERE performance_id = ${performanceId} AND state = 'draft')`
const SUBMITTED = { code: 'productions.report.submitted', reason: 'This show report is submitted, so it cannot change.', remedy: 'Add an addendum instead.' }

export const timingInput = z.object({
  kind: z.enum(TYPED_TIMING_KINDS),
  act: z.number().int().min(1).max(MAX_ACTS).optional(),
  at: z.number().int().positive().optional(),
}).strict().refine(t => (t.kind === 'act-up' || t.kind === 'act-down') === (t.act !== undefined), { path: ['act'], message: 'An act up or down says which act; nothing else does.' })
export const timingPatch = z.object({ at: z.number().int().positive() }).strict()
export const summaryInput = z.object({ summary: z.string().trim().max(TEXT).nullable() }).strict()
export const noteInput = z.object({
  departmentTermId: z.string().nullable().default(null),
  body: z.string().trim().min(1).max(TEXT),
  action: z.boolean().default(false),
}).strict()

/** Part 3 "Start": one report per performance, never for a cancelled one; a second start changes nothing. */
export function startReport(unit: UnitView, performance: ReportPerformance, by: string | null): void {
  if (performance.state === 'cancelled') refuse('productions.report.cancelled', 'A cancelled performance has no show report.', { status: 409 })
  const at = nowMs()
  unit.add(sql`INSERT INTO productions_show_reports (id, performance_id, production_id, state, started_by, created_at, updated_at)
    SELECT ${newId('pshr')}, f.id, f.production_id, 'draft', ${by}, ${at}, ${at} FROM core_performances f WHERE f.id = ${performance.id} AND f.state <> 'cancelled'
    ON CONFLICT (performance_id) DO NOTHING`)
}

async function assertDraft(performanceId: string): Promise<void> {
  if ((await reportOf(performanceId))?.state === 'submitted') refuse(SUBMITTED.code, SUBMITTED.reason, { status: 409, remedy: SUBMITTED.remedy })
}

/** A tapped or typed moment. Each is once per act, but holds; a show stop marks the report stopped. */
export async function recordTiming(unit: UnitView, actor: Actor, performance: ReportPerformance, input: z.infer<typeof timingInput>): Promise<string> {
  await assertDraft(performance.id)
  startReport(unit, performance, actor.accountId ?? null)
  const id = newId('prtm')
  const at = nowMs()
  const act = input.act ?? null
  const once = (REPEATED_KINDS as readonly TimingKind[]).includes(input.kind)
    ? sql`1`
    : sql`NOT EXISTS (SELECT 1 FROM productions_report_timings t WHERE t.report_id = r.id AND t.kind = ${input.kind} AND t.act IS ${act})`
  unit.add(sql`INSERT INTO productions_report_timings (id, report_id, kind, act, at, source, recorded_by, created_at, updated_at)
    SELECT ${id}, r.id, ${input.kind}, ${act}, ${input.at ?? at}, 'typed', ${actor.accountId ?? null}, ${at}, ${at}
    FROM productions_show_reports r WHERE r.performance_id = ${performance.id} AND r.state = 'draft' AND ${once}`)
    .expect(1, { code: 'productions.report.timing-recorded', reason: 'That moment is already recorded.', remedy: 'Change the time already there instead.' })
  if (input.kind === 'show-stop') unit.add(sql`UPDATE productions_show_reports SET show_stopped = 1, updated_at = ${at} WHERE id = ${DRAFT(performance.id)}`)
  return id
}

/** A typed time always wins: changing a prefilled one makes it typed, so Front of house no longer moves it. */
export async function changeTiming(unit: UnitView, actor: Actor, target: { performanceId: string, timingId: string }, input: z.infer<typeof timingPatch>): Promise<void> {
  const { performanceId, timingId } = target
  await assertDraft(performanceId)
  unit.add(sql`UPDATE productions_report_timings SET at = ${input.at}, source = 'typed', front_of_house_timing_id = NULL, recorded_by = ${actor.accountId ?? null}, updated_at = ${nowMs()}
    WHERE id = ${timingId} AND report_id = ${DRAFT(performanceId)}`)
    .expect(1, { code: 'core.not-found', reason: 'There is no such time on this report.' })
}

export async function removeTiming(unit: UnitView, performanceId: string, timingId: string): Promise<void> {
  await assertDraft(performanceId)
  unit.add(sql`DELETE FROM productions_report_timings WHERE id = ${timingId} AND report_id = ${DRAFT(performanceId)}`)
    .expect(1, { code: 'core.not-found', reason: 'There is no such time on this report.' })
  unit.add(sql`UPDATE productions_show_reports SET show_stopped = EXISTS (SELECT 1 FROM productions_report_timings t WHERE t.report_id = productions_show_reports.id AND t.kind = 'show-stop')
    WHERE id = ${DRAFT(performanceId)}`)
}

export async function setSummary(unit: UnitView, actor: Actor, performance: ReportPerformance, input: z.infer<typeof summaryInput>): Promise<void> {
  await assertDraft(performance.id)
  startReport(unit, performance, actor.accountId ?? null)
  unit.add(sql`UPDATE productions_show_reports SET summary = ${input.summary || null}, updated_at = ${nowMs()} WHERE performance_id = ${performance.id} AND state = 'draft'`)
    .expect(1, SUBMITTED)
}

async function assertDepartment(id: string | null): Promise<void> {
  if (id && !(await listTerms(DEPARTMENT_VOCABULARY, { group: 'production' })).some(t => t.id === id))
    refuse('productions.report.department', 'Choose one of the production departments.', { status: 422, fields: { departmentTermId: 'Not a production department.' } })
}

/** Before submit a note, after it an addendum, which never makes a task. */
export async function addNote(unit: UnitView, actor: Actor, performance: ReportPerformance, input: z.infer<typeof noteInput>): Promise<{ id: string, kind: 'note' | 'addendum' }> {
  await assertDepartment(input.departmentTermId)
  const report = await reportOf(performance.id)
  const kind = report?.state === 'submitted' ? 'addendum' : 'note'
  if (kind === 'note') startReport(unit, performance, actor.accountId ?? null)
  const id = newId('prnt')
  unit.add(sql`INSERT INTO productions_report_notes (id, report_id, kind, department_term_id, body, action, author_id, created_at)
    SELECT ${id}, r.id, ${kind}, ${input.departmentTermId}, ${input.body}, ${kind === 'note' && input.action ? 1 : 0}, ${actor.accountId!}, ${nowMs()}
    FROM productions_show_reports r WHERE r.performance_id = ${performance.id} AND r.state = ${kind === 'note' ? 'draft' : 'submitted'}`)
    .expect(1, { code: 'productions.report.changed', reason: 'The report was submitted just now.', remedy: 'Add it again as an addendum.' })
  return { id, kind }
}

/** Part 3 "Correct a note": the note's author, before submit, adds a correction; the screen shows the latest. */
export async function correctNote(unit: UnitView, actor: Actor, target: { performanceId: string, noteId: string }, input: z.infer<typeof noteInput>): Promise<string> {
  const { performanceId, noteId } = target
  await assertDraft(performanceId)
  await assertDepartment(input.departmentTermId)
  const id = newId('prnt')
  unit.add(sql`INSERT INTO productions_report_notes (id, report_id, kind, replaces_id, department_term_id, body, action, author_id, created_at)
    SELECT ${id}, n.report_id, 'correction', n.id, ${input.departmentTermId}, ${input.body}, ${input.action ? 1 : 0}, ${actor.accountId!}, ${nowMs()}
    FROM productions_report_notes n WHERE n.id = ${noteId} AND n.kind = 'note' AND ${inAccountScope('n.author_id', actor.accountId!)} AND n.report_id = ${DRAFT(performanceId)}`)
    .expect(1, { code: 'productions.report.not-your-note', reason: 'Only the note\'s author can correct it, and only before the report is submitted.' })
  return id
}
