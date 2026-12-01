// Show reports (part 3): submitting fixes the snapshot and makes action notes into tasks; sending round
// tells everyone who may read it, each department's notes first for its own members; the daily chase.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, useSetting, wordsFrom } from '#kit'
import type { Actor, UnitView } from '#kit'
import { canonicalAccount, holdersOf, notify } from '#modules/core'
import catalogue from '../i18n/en-GB.json'
import { LIMITS } from '../shared/productions'
import { missingToSubmit, runningTimes } from '../shared/show-reports'
import type { ReportPerformance, ReportSnapshot } from '../shared/show-reports'
import { tasks } from './db/schema'
import { addDays } from './task-dates'
import { teamFactHolders } from './team-facts'
import { currentNotes, houseCountOf, requireReport, timingsOf } from './show-reports'
import type { Report } from './show-reports'

const say = wordsFrom(catalogue)
export const submitInput = z.object({ houseCount: z.number().int().min(0).nullable().default(null) }).strict()

/** Due on the next performance's show day, or the day after the last. */
async function actionDueOn(performance: ReportPerformance): Promise<string> {
  const next = await first<{ day: string }>(`SELECT operating_day AS day FROM core_performances
    WHERE production_id = ? AND state = 'scheduled' AND starts_at > ? ORDER BY starts_at LIMIT 1`, performance.productionId, performance.startsAt)
  return next?.day ?? addDays(performance.day, 1)
}

async function actionTasks(unit: UnitView, report: Report, performance: ReportPerformance): Promise<number> {
  const actions = (await currentNotes(report.id)).filter(n => n.kind === 'note' && n.action)
  if (!actions.length) return 0
  const dueOn = await actionDueOn(performance)
  const at = nowMs()
  unit.insertSet(tasks, actions.map((n, i) => ({
    id: newId('ptsk'), productionId: performance.productionId, kind: 'task', title: n.body.length > LIMITS.itemTitle ? `${n.body.slice(0, LIMITS.itemTitle - 1)}…` : n.body,
    detail: n.body.length > LIMITS.itemTitle ? n.body : null, departmentTermId: n.departmentTermId, dueOn, state: 'open', sort: i, fromNoteId: n.id, createdBy: n.authorId, createdAt: at,
  })))
  return actions.length
}

/** Part 3 "Submit": conditional on draft; needs the act times or a show stop; fixes the snapshot. */
export async function submitReport(unit: UnitView, actor: Actor, performance: ReportPerformance, input: z.infer<typeof submitInput>): Promise<{ tasks: number, distributed: boolean }> {
  const report = await requireReport(performance.id)
  if (report.state === 'submitted') refuse('productions.report.submitted', 'This show report is already submitted.', { status: 409 })
  const timings = await timingsOf(report.id)
  const missing = missingToSubmit(timings)
  if (missing.length) {
    const words = missing.map(m => say(`productions.report.missing.${m}`))
    refuse('productions.report.incomplete', 'The report needs its act times before it is submitted.', { status: 422, remedy: `Still to record: ${words.join('; ')}. Or record a show stop.`, fields: { timings: words.join('; ') } })
  }
  const snapshot: ReportSnapshot = { houseCount: await houseCountOf(performance) ?? input.houseCount, ...runningTimes(timings), stopped: timings.some(t => t.kind === 'show-stop') }
  const at = nowMs()
  unit.add(sql`UPDATE productions_show_reports SET state = 'submitted', submitted_at = ${at}, submitted_by = ${actor.accountId ?? null}, snapshot = ${JSON.stringify(snapshot)}, updated_at = ${at}
    WHERE id = ${report.id} AND state = 'draft'`)
    .expect(1, { code: 'productions.report.changed', reason: 'Someone submitted this report just now.' })
  const made = await actionTasks(unit, report, performance)
  unit.audit({ action: 'state', record: ['productions.show-report', report.id], detail: { from: 'draft', to: 'submitted', tasks: made } })
  unit.announce('productions.show-report.submitted', { reportId: report.id, performanceId: performance.id, productionId: performance.productionId }, { record: ['productions.show-report', report.id] })
  const distributed = await useSetting('productions.reports.auto-distribute') === true
  if (distributed) await distribute(unit, { ...report, state: 'submitted', snapshot }, performance)
  return { tasks: made, distributed }
}

/** Everyone who may read it, but plain team members while the setting keeps reports to leads and stage management. */
async function readers(performance: ReportPerformance): Promise<string[]> {
  const holders = await holdersOf('productions.report.view', ['core.performance', performance.id])
  if (await useSetting('productions.reports.visible-to-team') === 'all-team') return holders
  const narrow = new Set([...await teamFactHolders('lead', performance.productionId), ...await teamFactHolders('stage-management', performance.productionId)])
  const plain = new Set((await teamFactHolders('member', performance.productionId)).filter(id => !narrow.has(id)))
  return holders.filter(id => !plain.has(id))
}

async function departmentsOf(productionId: string): Promise<Map<string, Set<string>>> {
  const rows = await all<{ accountId: string, departmentTermId: string }>(`SELECT m.account_id AS accountId, pos.department_term_id AS departmentTermId
    FROM productions_team_members m JOIN productions_positions pos ON pos.id = m.position_id WHERE m.production_id = ? AND m.left_on IS NULL`, productionId)
  const out = new Map<string, Set<string>>()
  for (const r of rows) {
    const id = await canonicalAccount(r.accountId)
    out.set(id, new Set([...out.get(id) ?? [], r.departmentTermId]))
  }
  return out
}

/** Part 3 "Distribute": by hand when the setting is off; once only. */
export async function distribute(unit: UnitView, report: Report, performance: ReportPerformance): Promise<number> {
  if (report.state !== 'submitted') refuse('productions.report.not-submitted', 'Only a submitted report is sent round.', { status: 409 })
  if (report.distributedAt) refuse('productions.report.distributed', 'This report has already been sent round.', { status: 409 })
  const [to, notes, departments] = await Promise.all([readers(performance), currentNotes(report.id), departmentsOf(performance.productionId)])
  const line = (n: { body: string, action: boolean }) => `- ${n.body}${n.action ? ` ${say('productions.report.mail.action')}` : ''}`
  unit.add(sql`UPDATE productions_show_reports SET distributed_at = ${nowMs()} WHERE id = ${report.id} AND state = 'submitted' AND distributed_at IS NULL`)
    .expect(1, { code: 'productions.report.distributed', reason: 'This report has already been sent round.' })
  unit.audit({ action: 'update', record: ['productions.show-report', report.id], detail: { distributed: to.length } })
  if (!to.length) return 0
  await notify(unit, 'productions.show-report.submitted', {
    to: to.map((accountId) => {
      const mine = departments.get(accountId) ?? new Set<string>()
      const ordered = [...notes].sort((a, b) => Number(!mine.has(a.departmentTermId ?? '')) - Number(!mine.has(b.departmentTermId ?? '')))
      return { accountId, dedupeKey: `show-report:${report.id}`, variables: { production: performance.productionTitle, summary: report.summary ?? say('productions.report.mail.no-summary'), notes: ordered.length ? ordered.map(line).join('\n') : say('productions.report.mail.no-notes') } }
    }),
    subject: ['productions.show-report', report.id],
  })
  return to.length
}

const DAY = 86_400_000 // not-policy: the task runs daily, so each performance falls in one day's window

/** Daily at 10:00 (PD-33): a report still draft, or never started, once it falls due: the writer, else stage management. */
export async function chaseReports(unit: UnitView): Promise<number> {
  const dueAfter = (await useSetting('productions.reports.due-after') as number) * 1000 // not-policy: seconds to milliseconds
  const now = nowMs()
  const rows = await all<{ performanceId: string, productionId: string, production: string, startedBy: string | null }>(`SELECT f.id AS performanceId, f.production_id AS productionId, p.title AS production, r.started_by AS startedBy
    FROM core_performances f JOIN core_productions p ON p.id = f.production_id LEFT JOIN productions_show_reports r ON r.performance_id = f.id
    WHERE f.state IN ('scheduled', 'completed') AND f.ends_at + ? <= ? AND f.ends_at + ? > ? AND coalesce(r.state, 'none') <> 'submitted'`, dueAfter, now, dueAfter + DAY, now)
  const to: { accountId: string, dedupeKey: string, variables: Record<string, string> }[] = []
  for (const r of rows) {
    const people = r.startedBy ? [await canonicalAccount(r.startedBy)] : await teamFactHolders('stage-management', r.productionId)
    for (const accountId of people) to.push({ accountId, dedupeKey: `chase:${r.performanceId}`, variables: { production: r.production } })
  }
  if (to.length) await notify(unit, 'productions.show-report.chase', { to })
  return to.length
}
