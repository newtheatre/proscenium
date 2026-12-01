// The call (PP-08 to PP-11, rules C1 to C5): a form in the season's slot `programme-planning.call`.
// Forms has no bindable writer yet, so the template's arrival and resubmit moves run make-entry and
// its accepting move runs accept-entry (08-stories.md, "As built: the call").
import { first, newId, nowMs, refuse, theatreTimeZone } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { instantOfLocal } from '#kit/clock'
import { listTerms } from '#modules/core'
import { decideSlotResponse } from '#modules/forms'
import { ENTRY_LIMITS, SLOT_CHOICES, TECH_NEED, WINDOW_KINDS } from '../shared/plans'
import type { WindowKind } from '../shared/entry'
import { accept, decline, withdraw } from './decisions'
import { entryWindows } from './db/schema'
import { creditLater, creditsFor, teamFrom, writeTeam } from './call-team'
import type { Proposed } from './call-team'
import { planOfSeason, requireEntry, requirePlan, seasonByKey, startPlan } from './plans'
import type { EntryRow, Plan } from './plans'

export const CALL_SLOT = 'programme-planning.call'
export const callRef = (responseId: string) => `forms:response:${responseId}`

interface Answer { value: unknown, text: string, entries?: Record<string, Answer | undefined>[] }
export interface CallAnswers {
  runId: string
  input: Record<string, Answer | undefined>
  response: { id: string, personId: string | null, subjectType: string | null, subjectId: string | null }
  actorId: string | null
}

export interface CallFields extends CallLists { title: string, minutes: number | null, getInMinutes: number, getOutMinutes: number, performancesWanted: number, rightsStatus: string, needs: string[] }
interface CallLists { slots: string[], windows: { kind: WindowKind, startsAt: number, endsAt: number }[], collections: string[], team: Proposed[] }

const whole = (answer: Answer | undefined, least: number, most: number): number | null => {
  const n = typeof answer?.value === 'number' ? Math.round(answer.value) : Number.NaN
  return Number.isFinite(n) ? Math.min(Math.max(n, least), most) : null
}

/** What the bound answers say about the entry; tech needs are matched to the vocabulary by name. */
export async function callFields(input: CallAnswers['input']): Promise<CallFields | null> {
  const title = input.title?.text.trim().slice(0, ENTRY_LIMITS.title)
  if (!title) return null
  const rights = input.rights?.value
  const named = new Set((input.needs?.text ?? '').split(';').map(s => s.trim().toLowerCase()).filter(Boolean))
  const terms = named.size ? await listTerms(TECH_NEED) : []
  return {
    title,
    minutes: whole(input.minutes, 1, ENTRY_LIMITS.minutes),
    getInMinutes: whole(input.getIn, 0, ENTRY_LIMITS.getInOut) ?? 0,
    getOutMinutes: whole(input.getOut, 0, ENTRY_LIMITS.getInOut) ?? 0,
    performancesWanted: whole(input.wanted, 1, ENTRY_LIMITS.wanted) ?? 1,
    rightsStatus: rights === true ? 'needed' : rights === false ? 'none-needed' : 'unknown',
    needs: terms.filter(t => named.has(t.label.toLowerCase())).map(t => t.id),
    ...await listsFrom(input),
  }
}

/** The answers that are lists: slots chosen, entry windows, collections asked for and the team. */
async function listsFrom(input: CallAnswers['input']): Promise<CallLists> {
  return { slots: chosen(input.slots?.value), windows: await windowsFrom(input.windows?.entries ?? []), collections: chosen(input.collections?.value, COLLECTIONS), team: teamFrom(input.team) }
}

const COLLECTIONS = 40 // not-policy: the bound an entry's page puts on its collections
const ENTRY_WINDOWS = 40 // not-policy: the bound an entry's page puts on its windows
const at = (value: unknown, zone: string): number | null => typeof value === 'string' && value.length === 16 ? instantOfLocal(value.slice(0, 10), value.slice(11), zone) : null // not-policy: forms' YYYY-MM-DDTHH:mm

/** W6 from a repeating group: each entry a kind and its two times, in the theatre's zone; an entry that ends before it starts is left out. */
async function windowsFrom(entries: Record<string, Answer | undefined>[]): Promise<CallLists['windows']> {
  if (!entries.length) return []
  const zone = await theatreTimeZone()
  return entries.flatMap((e) => {
    const kind = WINDOW_KINDS.find(k => k === e.kind?.value) ?? 'can'
    const [startsAt, endsAt] = [at(e.from?.value, zone), at(e.to?.value, zone)]
    return startsAt !== null && endsAt !== null && endsAt > startsAt ? [{ kind, startsAt, endsAt }] : []
  }).slice(0, ENTRY_WINDOWS)
}

const chosen = (value: unknown, most = SLOT_CHOICES): string[] => (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string').slice(0, most)

/** The season's plan, started when the call's first response arrives (C1). */
async function planFor(unit: UnitView, seasonId: string): Promise<Pick<Plan, 'id' | 'state'>> {
  const existing = await planOfSeason(seasonId)
  if (existing) return existing
  const { planId } = await startPlan(unit, await seasonByKey(seasonId))
  return { id: planId, state: 'planning' }
}

const entryOf = (ref: string) => first<{ id: string, planId: string, state: string }>('SELECT id, plan_id AS planId, state FROM programme_planning_entries WHERE source_ref = ? ORDER BY created_at DESC LIMIT 1', ref)

function writeNeeds(unit: UnitView, entryId: string, needs: string[], at: number): void {
  unit.add({ sql: 'DELETE FROM programme_planning_entry_needs WHERE entry_id = ?', params: [entryId] })
  if (needs.length) unit.add({
    sql: 'INSERT INTO programme_planning_entry_needs (entry_id, term_id, level, created_at, updated_at) SELECT ?, value, \'required\', ?, ? FROM json_each(?)',
    params: [entryId, at, at, JSON.stringify(needs)],
  })
}

/** PP-17: the slots chosen, in the order given, kept only where they are the entry's own plan's. */
function writeChoices(unit: UnitView, entry: { id: string, planId: string }, slots: string[], at: number): void {
  unit.add({ sql: 'DELETE FROM programme_planning_slot_choices WHERE entry_id = ?', params: [entry.id] })
  if (slots.length) unit.add({
    sql: `INSERT INTO programme_planning_slot_choices (entry_id, offered_slot_id, rank, created_at, updated_at)
          SELECT ?, o.id, row_number() OVER (ORDER BY min(j.key)), ?, ? FROM json_each(?) j JOIN programme_planning_offered_slots o ON o.id = j.value AND o.plan_id = ? GROUP BY o.id`,
    params: [entry.id, at, at, JSON.stringify(slots), entry.planId],
  })
}

function writeWindows(unit: UnitView, entryId: string, windows: CallLists['windows']): void {
  unit.add({ sql: 'DELETE FROM programme_planning_entry_windows WHERE entry_id = ?', params: [entryId] })
  if (windows.length) unit.insertSet(entryWindows, windows.map(w => ({ entryId, ...w })))
}

/** The collections asked for, kept only where they are the plan's season's or of no season, and not archived. */
function writeCollections(unit: UnitView, entry: { id: string, planId: string }, ids: string[], at: number): void {
  unit.add({
    sql: `UPDATE programme_planning_entries SET collection_ids = (SELECT coalesce(json_group_array(c.id), '[]') FROM core_collections c
            WHERE c.id IN (SELECT value FROM json_each(?)) AND c.state <> 'archived' AND (c.season_id IS NULL OR c.season_id = (SELECT season_id FROM programme_planning_plans WHERE id = ?))), updated_at = ?
          WHERE id = ? AND state = 'candidate'`,
    params: [JSON.stringify(ids), entry.planId, at, entry.id],
  })
}

/** Everything an entry holds as a list, from the answers: needs, slots chosen, windows, collections and team. */
async function writeLists(unit: UnitView, entry: { id: string, planId: string }, fields: CallFields, at: number): Promise<void> {
  writeNeeds(unit, entry.id, fields.needs, at)
  writeChoices(unit, entry, fields.slots, at)
  writeWindows(unit, entry.id, fields.windows)
  writeCollections(unit, entry, fields.collections, at)
  await writeTeam(unit, entry.id, fields.team, at)
}

function bump(unit: UnitView, planId: string, at: number): void {
  unit.add({ sql: 'UPDATE programme_planning_plans SET version = version + 1, updated_at = ? WHERE id = ? AND state <> \'closed\'', params: [at, planId] })
    .expect(1, { code: 'programme-planning.plan.closed', reason: 'This plan is closed.', remedy: 'Reopen the plan to take proposals.' })
}

/** C4 and C5: the response's entry made, or brought up to date while it is a candidate. */
export async function makeEntry(unit: UnitView, call: CallAnswers): Promise<{ skipped: string } | { record: [string, string] }> {
  if (call.response.subjectType !== 'core.season' || !call.response.subjectId) return { skipped: 'No entry was made: this response is not about a season.' }
  const fields = await callFields(call.input)
  if (!fields) return { skipped: 'No entry was made: the proposal has no title. Add it to the board by hand instead.' }
  const at = nowMs()
  const ref = callRef(call.response.id)
  const existing = await entryOf(ref)
  if (existing) {
    if (existing.state !== 'candidate') return { skipped: 'The entry was not changed: it has been decided, so it is the programmer\'s now.' }
    bump(unit, existing.planId, at)
    unit.add({
      sql: `UPDATE programme_planning_entries SET title = ?, minutes = ?, get_in_minutes = ?, get_out_minutes = ?, performances_wanted = ?, rights_status = ?, updated_at = ?
            WHERE id = ? AND state = 'candidate'`,
      params: [fields.title, fields.minutes, fields.getInMinutes, fields.getOutMinutes, fields.performancesWanted, fields.rightsStatus, at, existing.id],
    }).expect(1, { code: 'programme-planning.entry.decided', reason: 'This entry has just been decided.' })
    await writeLists(unit, existing, fields, at)
    unit.audit({ action: 'update', record: ['programme-planning.entry', existing.id], detail: { source: 'call', runId: call.runId } })
    return { record: ['programme-planning.entry', existing.id] }
  }
  const plan = await planFor(unit, call.response.subjectId)
  if (plan.state === 'closed') return { skipped: 'No entry was made: the season\'s plan is closed.' }
  const id = newId('ppen')
  bump(unit, plan.id, at)
  unit.add({
    sql: `INSERT INTO programme_planning_entries (id, plan_id, source, source_ref, title, kind, state, applicant_account_id, minutes, get_in_minutes, get_out_minutes,
            performances_wanted, rights_status, created_at, updated_at)
          VALUES (?, ?, 'call', ?, ?, 'own', 'candidate', ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, plan.id, ref, fields.title, call.response.personId, fields.minutes, fields.getInMinutes, fields.getOutMinutes, fields.performancesWanted, fields.rightsStatus, at, at],
  })
  await writeLists(unit, { id, planId: plan.id }, fields, at)
  unit.audit({ action: 'create', record: ['programme-planning.entry', id], detail: { source: 'call', runId: call.runId } })
  unit.announce('programme-planning.entry.added', { entryId: id, planId: plan.id }, { record: ['programme-planning.entry', id] })
  return { record: ['programme-planning.entry', id] }
}

/** The response's live entry and its plan, or null when it never made one or it has gone. */
export async function callEntry(responseId: string): Promise<{ plan: Plan, entry: EntryRow } | null> {
  const found = await entryOf(callRef(responseId))
  if (!found) return null
  const plan = await requirePlan(found.planId)
  return { plan, entry: await requireEntry(plan, found.id) }
}

/** E4 from the review (PP-10): accepted once, with the proposed team credited; a second run finds it decided and says so. */
export async function acceptEntry(unit: UnitView, call: Pick<CallAnswers, 'response' | 'actorId' | 'input'>): Promise<{ skipped: string } | { record: [string, string] }> {
  const found = await callEntry(call.response.id)
  if (!found) refuse('programme-planning.entry.not-yet', 'This proposal is not on the board yet.', { status: 409, remedy: 'Wait a moment and run it again.' })
  const { plan, entry } = found!
  const team = teamFrom(call.input.team)
  if (entry.state === 'accepted' && entry.productionId) {
    await creditLater(unit, entry.productionId, team)
    return { record: ['core.production', entry.productionId] }
  }
  if (entry.state !== 'candidate') return { skipped: 'No production was made: the entry has been declined or withdrawn.' }
  if (call.actorId && entry.applicantAccountId && await first(`SELECT 1 WHERE ?1 IN (${accountScopeSql('?2')})`, entry.applicantAccountId, call.actorId))
    return { skipped: 'No production was made: nobody can accept their own proposal. Somebody else can accept it from the board.' }
  const productionId = await accept(unit, plan, entry, { version: plan.version, credits: await creditsFor(team) })
  return { record: ['core.production', productionId] }
}

/** E4, E5: a call's entry decided on the board moves its response the same way, as the decider would in review. */
export async function decideCall(unit: UnitView, entry: Pick<EntryRow, 'sourceRef'>, outcome: 'approved' | 'declined', actor: Actor): Promise<void> {
  const prefix = callRef('')
  if (entry.sourceRef?.startsWith(prefix)) await decideSlotResponse(unit, { slot: CALL_SLOT, responseId: entry.sourceRef.slice(prefix.length), outcome, actor })
}

/** E5 and E6 from forms (PP-11): a declined or withdrawn proposal leaves the board while it is a candidate. */
export async function settleEntry(unit: UnitView, responseId: string, outcome: 'declined' | 'withdrawn'): Promise<void> {
  const found = await callEntry(responseId)
  if (!found || found.entry.state !== 'candidate' || found.plan.state === 'closed') return
  if (outcome === 'declined') decline(unit, found.plan, found.entry, { version: found.plan.version, reason: 'call' })
  else await withdraw(unit, found.plan, found.entry, { version: found.plan.version, reason: 'applicant' })
}
