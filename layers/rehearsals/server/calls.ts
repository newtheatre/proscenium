// Making, changing, publishing, cancelling and deleting a rehearsal call (part 3, "Call states" and
// "Making a call"). Each move is one conditional update naming the state it expects, with its room
// booking's statements and its event in the same unit, so a call and its room never disagree.
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, type Actor, type UnitView } from '#kit'
import { requireKind, type Kind } from './kinds'
import { clampTimes, planLineup, writeLineup, type LineupPlan } from './lineup'
import { bookRoom, giveUpRoom, moveRoom } from './rooms'
import { activeSchedule } from './schedules'
import { noteChange, tellCancelled, tellPublished } from './telling'
import { markClashes, warningsFor, type CalledPerson } from './warnings'
import type { CallChange, CallInput, CallAnswer, Lineup } from '../shared/calls'
import type { CallWarning } from '../shared/warnings'
import type { CallState, RoomState } from '../shared/states'

const FIVE_MINUTES = 300_000 // not-policy: rule C2's boundary
const SIXTEEN_HOURS = 57_600_000 // not-policy: rule C2's longest call

export interface Call {
  id: string
  scheduleId: string
  productionId: string
  kindTermId: string
  title: string | null
  startsAt: number
  endsAt: number
  bookableId: string | null
  place: string | null
  roomState: RoomState
  state: CallState
  version: number
  notes: string | null
  privateNotes: string | null
}

interface CallRow { id: string, schedule_id: string, production_id: string, kind_term_id: string, title: string | null, starts_at: number, ends_at: number, bookable_id: string | null, place: string | null, room_state: RoomState, state: CallState, version: number, notes: string | null, private_notes: string | null }

const toCall = (r: CallRow): Call => ({
  id: r.id, scheduleId: r.schedule_id, productionId: r.production_id, kindTermId: r.kind_term_id, title: r.title, startsAt: r.starts_at, endsAt: r.ends_at,
  bookableId: r.bookable_id, place: r.place, roomState: r.room_state, state: r.state, version: r.version, notes: r.notes, privateNotes: r.private_notes,
})

export async function getCall(id: string): Promise<Call | null> {
  const row = await first<CallRow>('SELECT * FROM rehearsals_calls WHERE id = ?', id)
  return row ? toCall(row) : null
}

export async function requireCall(id: string): Promise<Call> {
  return await getCall(id) ?? refuse('core.not-found', 'There is no such rehearsal call.', { status: 404 })
}

const rule = (id: string, reason: string, field?: string): never =>
  refuse('rehearsals.rule', reason, { status: 422, detail: { rule: id }, fields: field ? { [field]: reason } : undefined })

/** C2: start before end, both on a five-minute mark, at most sixteen hours, and starting ahead. */
function checkTimes(startsAt: number, endsAt: number): void {
  if (endsAt <= startsAt) rule('C2', 'The call must end after it starts.', 'endsAt')
  if (startsAt % FIVE_MINUTES || endsAt % FIVE_MINUTES) rule('C2', 'Calls start and end on the five-minute mark.', 'startsAt')
  if (endsAt - startsAt > SIXTEEN_HOURS) rule('C2', 'A call can be at most sixteen hours long.', 'endsAt')
  if (startsAt <= nowMs()) rule('C2', 'That time has already started.', 'startsAt')
}

/** The room booking's title: the call's own, else its kind. */
const titleOf = (title: string | null, kind: Kind) => title ?? kind.label

/** The lineup a save asks for, planned against the call's times; none when the save leaves it out. */
async function lineupOf(call: { id: string, productionId: string, scheduleId: string, startsAt: number, endsAt: number }, input: Lineup): Promise<LineupPlan | null> {
  if (input.units === undefined && input.people === undefined) return null
  const current = input.units === undefined || input.people === undefined
    ? await currentLineup(call.id)
    : { units: [], people: [] }
  return planLineup(call, { units: input.units ?? current.units, people: input.people ?? current.people, confirmRemoval: input.confirmRemoval })
}

/** The running order and the people named directly, as they are now; a unit's person with own times keeps them only while still called. */
async function currentLineup(callId: string): Promise<{ units: NonNullable<Lineup['units']>, people: (NonNullable<Lineup['people']>[number] & { timesOnly: boolean })[] }> {
  const units = await all<{ unit_id: string, at_local: string | null }>('SELECT unit_id, at_local FROM rehearsals_call_units WHERE call_id = ? ORDER BY sort', callId)
  const people = await all<{ account_id: string, from_at: number | null, until_at: number | null, source: string }>('SELECT account_id, from_at, until_at, source FROM rehearsals_call_people WHERE call_id = ? AND (source = \'added\' OR from_at IS NOT NULL OR until_at IS NOT NULL)', callId)
  return { units: units.map(u => ({ unitId: u.unit_id, atLocal: u.at_local })), people: people.map(p => ({ accountId: p.account_id, fromAt: p.from_at, untilAt: p.until_at, timesOnly: p.source === 'unit' })) }
}

/** W1 to W7 on the call as saved, with clash marked in the same unit (written after its lineup). */
async function warn(unit: UnitView, actor: Actor, call: { id: string, productionId: string, startsAt: number, endsAt: number }, people: CalledPerson[]): Promise<CallWarning[]> {
  const schedule = await activeSchedule(call.productionId)
  const warnings = await warningsFor({ ...call, firstDate: schedule.firstDate, lastDate: schedule.lastDate }, people, actor)
  markClashes(unit, call.id, warnings)
  return warnings
}

/** The people called after a change: the new lineup, or those called now with own times outside the new times dropped as clampTimes drops them. */
async function calledAfter(callId: string, { startsAt, endsAt }: { startsAt: number, endsAt: number }, plan: LineupPlan | null): Promise<CalledPerson[]> {
  if (plan) return plan.people
  const inside = (at: number | null) => at !== null && at >= startsAt && at <= endsAt ? at : null
  const rows = await all<{ account_id: string, from_at: number | null, until_at: number | null }>('SELECT account_id, from_at, until_at FROM rehearsals_call_people WHERE call_id = ? ORDER BY account_id', callId)
  return rows.map(r => ({ accountId: r.account_id, fromAt: inside(r.from_at), untilAt: inside(r.until_at) }))
}

/** C1 to C6 and B1: a draft call, with its room booking when it is in a room. */
export async function makeCall(unit: UnitView, actor: Actor, input: CallInput): Promise<CallAnswer> {
  const schedule = await activeSchedule(input.productionId)
  checkTimes(input.startsAt, input.endsAt)
  const kind = await requireKind(input.kindTermId)
  const callId = newId('rhcl')
  const plan = await lineupOf({ id: callId, productionId: input.productionId, scheduleId: schedule.id, startsAt: input.startsAt, endsAt: input.endsAt }, input)
  const roomState: RoomState = input.bookableId
    ? await bookRoom(unit, actor, { callId, productionId: input.productionId, bookableId: input.bookableId, startsAt: input.startsAt, endsAt: input.endsAt, title: titleOf(input.title, kind), kind })
    : 'none'
  const at = nowMs()
  unit.add(sql`INSERT INTO rehearsals_calls (id, schedule_id, production_id, kind_term_id, title, starts_at, ends_at, bookable_id, place, room_state, state, notes, private_notes, created_by, created_at, updated_at)
    SELECT ${callId}, ${schedule.id}, ${input.productionId}, ${kind.id}, ${input.title}, ${input.startsAt}, ${input.endsAt}, ${input.bookableId}, ${input.place}, ${roomState}, 'draft',
      ${input.notes}, ${input.privateNotes}, ${actor.accountId!}, ${at}, ${at}
    WHERE EXISTS (SELECT 1 FROM rehearsals_schedules WHERE id = ${schedule.id} AND state = 'active')`)
    .expect(1, { code: 'rehearsals.closed', reason: 'This rehearsal schedule closed just now.' })
  if (plan) writeLineup(unit, plan)
  const warnings = await warn(unit, actor, { id: callId, productionId: input.productionId, startsAt: input.startsAt, endsAt: input.endsAt }, plan?.people ?? [])
  unit.audit({ action: 'create', record: ['rehearsals.call', callId], detail: { called: plan?.people.length ?? 0 } })
  return { callId, roomState, warnings }
}

/** Which parts of a call a change touches (rule N1): the room follows any of them. */
function touches(call: Call, change: CallChange) {
  const when = call.startsAt !== change.startsAt || call.endsAt !== change.endsAt
  const where = call.bookableId !== change.bookableId || call.place !== change.place
  return { when, where, room: when || where || call.kindTermId !== change.kindTermId || call.title !== change.title }
}

/** B2 and B3: the room follows a change of time, room, kind or title, or is given up for a place in words. */
async function followChange(unit: UnitView, actor: Actor, call: Call, change: CallChange & { kind: Kind }): Promise<RoomState> {
  const { kind } = change
  if (change.bookableId && touches(call, change).room)
    return moveRoom(unit, actor, { callId: call.id, productionId: call.productionId, bookableId: change.bookableId, startsAt: change.startsAt, endsAt: change.endsAt, title: titleOf(change.title, kind), kind })
  if (!change.bookableId && call.bookableId) {
    await giveUpRoom(unit, call.id, actor.accountId ?? null)
    return 'none'
  }
  return call.roomState
}

/** A call that can still change: draft or published, on an active schedule, and not started unless it is being moved ahead. */
async function assertChangeable(call: Call, change: CallChange): Promise<void> {
  if (call.state !== 'draft' && call.state !== 'published') refuse('rehearsals.closed', 'This call has ended or been cancelled, so it can no longer be changed.', { status: 409 })
  await activeSchedule(call.productionId)
  if (touches(call, change).when) checkTimes(change.startsAt, change.endsAt)
  else if (call.startsAt <= nowMs()) refuse('rehearsals.closed', 'This call has started, so it can no longer be changed.', { status: 409 })
}

/**
 * B2: a draft or published call's kind, times, room or place, title and notes. The room booking moves
 * in the same unit; a published call's change raises its version, and a change of time or place is announced (N1).
 */
export async function changeCall(unit: UnitView, actor: Actor, call: Call, change: CallChange): Promise<CallAnswer> {
  await assertChangeable(call, change)
  const kind = await requireKind(change.kindTermId, change.kindTermId === call.kindTermId)
  const plan = await lineupOf({ ...call, startsAt: change.startsAt, endsAt: change.endsAt }, change)
  const roomState = await followChange(unit, actor, call, { ...change, kind })
  const t = touches(call, change)
  const changed = isChange(call, change, plan)
  unit.add(sql`UPDATE rehearsals_calls SET kind_term_id = ${kind.id}, title = ${change.title}, starts_at = ${change.startsAt}, ends_at = ${change.endsAt},
      bookable_id = ${change.bookableId}, place = ${change.place}, room_state = ${roomState}, room_lost_reason = ${roomState === 'lost' ? sql`room_lost_reason` : null},
      notes = ${change.notes}, private_notes = ${change.privateNotes}, version = version + ${changed ? 1 : 0}, updated_at = ${nowMs()}
    WHERE id = ${call.id} AND state = ${call.state} AND version = ${call.version}`)
    .expect(1, { code: 'rehearsals.call.changed', reason: 'This call changed just now, so nothing was saved.', remedy: 'Reload it and try again.' })
  if (plan) writeLineup(unit, plan)
  else if (t.when) clampTimes(unit, call.id, change.startsAt, change.endsAt)
  if (changed) await noteChange(unit, changeOf(call, change.startsAt, plan, t.when || t.where))
  if (changed && (t.when || t.where)) announceChange(unit, call, { ...change, kind })
  const warnings = await warn(unit, actor, { ...call, startsAt: change.startsAt, endsAt: change.endsAt }, await calledAfter(call.id, change, plan))
  unit.audit({ action: 'update', record: ['rehearsals.call', call.id], detail: { added: plan?.added.length ?? 0, removed: plan?.removed.length ?? 0 } })
  return { callId: call.id, roomState, warnings }
}

const recasts = (plan: LineupPlan | null) => !!plan && (plan.added.length > 0 || plan.removed.length > 0 || plan.retimed.length > 0 || plan.orderChanged)

/** N1, N2: who a published call's change reaches; a new time or place, or running order, reaches everyone. */
function changeOf(call: Call, startsAt: number, plan: LineupPlan | null, moved: boolean) {
  return {
    callId: call.id, startsAt, oldVersion: call.version, newVersion: call.version + 1,
    everyone: moved || !!plan?.orderChanged, affected: plan ? [...plan.added, ...plan.retimed] : [], removedTold: plan?.removedTold ?? [],
  }
}

/** N1: what the people called would be told about raises a published call's version. */
function isChange(call: Call, change: CallChange, plan: LineupPlan | null): boolean {
  const t = touches(call, change)
  return call.state === 'published' && (t.when || t.where || call.notes !== change.notes || recasts(plan))
}

/** N1: a published call's new time or place, announced. */
function announceChange(unit: UnitView, call: Call, change: CallChange & { kind: Kind }): void {
  unit.announce('rehearsals.call.changed', {
    callId: call.id, productionId: call.productionId, kindSlug: change.kind.slug, version: call.version + 1,
    oldStartsAt: call.startsAt, oldEndsAt: call.endsAt, startsAt: change.startsAt, endsAt: change.endsAt,
  }, { record: ['rehearsals.call', call.id] })
}

/** RH-14, U5: a call's lineup alone, with its units' people read afresh; a published call's recast raises its version. */
export async function changeLineup(unit: UnitView, actor: Actor, call: Call, input: Lineup): Promise<{ added: number, removed: number, warnings: CallWarning[] }> {
  if (call.state !== 'draft' && call.state !== 'published') refuse('rehearsals.closed', 'This call has ended or been cancelled, so it can no longer be changed.', { status: 409 })
  if (call.startsAt <= nowMs()) refuse('rehearsals.closed', 'This call has started, so it can no longer be changed.', { status: 409 })
  await activeSchedule(call.productionId)
  const current = await currentLineup(call.id)
  const plan = await planLineup(call, { units: input.units ?? current.units, people: input.people ?? current.people, confirmRemoval: input.confirmRemoval })
  const changed = call.state === 'published' && recasts(plan)
  unit.add(sql`UPDATE rehearsals_calls SET version = version + ${changed ? 1 : 0}, updated_at = ${nowMs()} WHERE id = ${call.id} AND state = ${call.state} AND version = ${call.version}`)
    .expect(1, { code: 'rehearsals.call.changed', reason: 'This call changed just now, so nothing was saved.', remedy: 'Reload it and try again.' })
  writeLineup(unit, plan)
  if (changed) await noteChange(unit, changeOf(call, call.startsAt, plan, false))
  const warnings = await warn(unit, actor, call, plan.people)
  unit.audit({ action: 'update', record: ['rehearsals.call', call.id], detail: { added: plan.added.length, removed: plan.removed.length } })
  return { added: plan.added.length, removed: plan.removed.length, warnings }
}

/** S4: one draft call published on its own, before it starts. */
export async function publishCall(unit: UnitView, call: Call): Promise<void> {
  if (call.state !== 'draft') refuse('rehearsals.call.not-draft', 'Only a draft call can be published.', { status: 409 })
  const kind = await requireKind(call.kindTermId, true)
  const at = nowMs()
  unit.add(sql`UPDATE rehearsals_calls SET state = 'published', published_at = ${at}, updated_at = ${at} WHERE id = ${call.id} AND state = 'draft' AND starts_at > ${at}`)
    .expect(1, { code: 'rehearsals.call.not-draft', reason: 'This call has started or changed, so it was not published.', remedy: 'Reload it.' })
  unit.announce('rehearsals.call.published', { callId: call.id, productionId: call.productionId, kindSlug: kind.slug, startsAt: call.startsAt, endsAt: call.endsAt, sheetId: null }, { record: ['rehearsals.call', call.id] })
  await tellPublished(unit, call.id, call.version)
  unit.audit({ action: 'update', record: ['rehearsals.call', call.id], detail: { published: true } })
}

/** Published to Cancelled, before its end, with a note for the people called; the room is given up (B3). */
export async function cancelCall(unit: UnitView, actor: Actor, call: Call, note: string): Promise<void> {
  if (call.state !== 'published') refuse('rehearsals.call.not-published', call.state === 'draft' ? 'A draft is deleted, not cancelled.' : 'This call has already ended or been cancelled.', { status: 409 })
  const kind = await requireKind(call.kindTermId, true)
  const at = nowMs()
  unit.add(sql`UPDATE rehearsals_calls SET state = 'cancelled', cancel_note = ${note}, cancelled_at = ${at}, version = version + 1, updated_at = ${at}
    WHERE id = ${call.id} AND state = 'published' AND ends_at > ${at}`)
    .expect(1, { code: 'rehearsals.call.not-published', reason: 'This call has ended or changed, so it was not cancelled.', remedy: 'Reload it.' })
  await giveUpRoom(unit, call.id, actor.accountId ?? null)
  await tellCancelled(unit, call.id, note)
  const kindRemains = !!await first('SELECT 1 FROM rehearsals_calls WHERE production_id = ? AND kind_term_id = ? AND id <> ? AND state IN (\'published\', \'done\')', call.productionId, call.kindTermId, call.id)
  unit.announce('rehearsals.call.cancelled', { callId: call.id, productionId: call.productionId, kindSlug: kind.slug, kindRemains }, { record: ['rehearsals.call', call.id] })
  unit.audit({ action: 'update', record: ['rehearsals.call', call.id], detail: { cancelled: true } })
}

/** A draft is removed with its running order and people, and its room booking cancelled in the same unit. Nobody is told. */
export async function deleteDraft(unit: UnitView, actor: Actor, call: Call): Promise<void> {
  if (call.state !== 'draft') refuse('rehearsals.call.not-draft', 'Only a draft call can be deleted; cancel a published one.', { status: 409 })
  const draft = sql`call_id IN (SELECT id FROM rehearsals_calls WHERE id = ${call.id} AND state = 'draft')`
  unit.add(sql`DELETE FROM rehearsals_call_units WHERE ${draft}`)
  unit.add(sql`DELETE FROM rehearsals_call_people WHERE ${draft}`)
  unit.add(sql`DELETE FROM rehearsals_calls WHERE id = ${call.id} AND state = 'draft'`)
    .expect(1, { code: 'rehearsals.call.not-draft', reason: 'This call was published just now, so it was not deleted.', remedy: 'Reload it.' })
  await giveUpRoom(unit, call.id, actor.accountId ?? null)
  unit.audit({ action: 'delete', record: ['rehearsals.call', call.id] })
}
