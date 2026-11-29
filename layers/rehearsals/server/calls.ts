// Making, changing, publishing, cancelling and deleting a rehearsal call (part 3, "Call states" and
// "Making a call"). Each move is one conditional update naming the state it expects, with its room
// booking's statements and its event in the same unit, so a call and its room never disagree.
import { sql } from 'drizzle-orm'
import { first, newId, nowMs, refuse, type Actor, type UnitView } from '#kit'
import { requireKind, type Kind } from './kinds'
import { bookRoom, giveUpRoom, moveRoom } from './rooms'
import { activeSchedule } from './schedules'
import type { CallChange, CallInput, CallAnswer } from '../shared/calls'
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

/** C1 to C6 and B1: a draft call, with its room booking when it is in a room. */
export async function makeCall(unit: UnitView, actor: Actor, input: CallInput): Promise<CallAnswer> {
  const schedule = await activeSchedule(input.productionId)
  checkTimes(input.startsAt, input.endsAt)
  const kind = await requireKind(input.kindTermId)
  const callId = newId('rhcl')
  const roomState: RoomState = input.bookableId
    ? await bookRoom(unit, actor, { callId, productionId: input.productionId, bookableId: input.bookableId, startsAt: input.startsAt, endsAt: input.endsAt, title: titleOf(input.title, kind), kind })
    : 'none'
  const at = nowMs()
  unit.add(sql`INSERT INTO rehearsals_calls (id, schedule_id, production_id, kind_term_id, title, starts_at, ends_at, bookable_id, place, room_state, state, notes, private_notes, created_by, created_at, updated_at)
    SELECT ${callId}, ${schedule.id}, ${input.productionId}, ${kind.id}, ${input.title}, ${input.startsAt}, ${input.endsAt}, ${input.bookableId}, ${input.place}, ${roomState}, 'draft',
      ${input.notes}, ${input.privateNotes}, ${actor.accountId!}, ${at}, ${at}
    WHERE EXISTS (SELECT 1 FROM rehearsals_schedules WHERE id = ${schedule.id} AND state = 'active')`)
    .expect(1, { code: 'rehearsals.closed', reason: 'This rehearsal schedule closed just now.' })
  unit.audit({ action: 'create', record: ['rehearsals.call', callId] })
  return { callId, roomState }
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
  const roomState = await followChange(unit, actor, call, { ...change, kind })
  const t = touches(call, change)
  const changed = call.state === 'published' && (t.when || t.where || call.notes !== change.notes)
  unit.add(sql`UPDATE rehearsals_calls SET kind_term_id = ${kind.id}, title = ${change.title}, starts_at = ${change.startsAt}, ends_at = ${change.endsAt},
      bookable_id = ${change.bookableId}, place = ${change.place}, room_state = ${roomState}, room_lost_reason = ${roomState === 'lost' ? sql`room_lost_reason` : null},
      notes = ${change.notes}, private_notes = ${change.privateNotes}, version = version + ${changed ? 1 : 0}, updated_at = ${nowMs()}
    WHERE id = ${call.id} AND state = ${call.state} AND version = ${call.version}`)
    .expect(1, { code: 'rehearsals.call.changed', reason: 'This call changed just now, so nothing was saved.', remedy: 'Reload it and try again.' })
  if (changed && (t.when || t.where)) {
    unit.announce('rehearsals.call.changed', {
      callId: call.id, productionId: call.productionId, kindSlug: kind.slug, version: call.version + 1,
      oldStartsAt: call.startsAt, oldEndsAt: call.endsAt, startsAt: change.startsAt, endsAt: change.endsAt,
    }, { record: ['rehearsals.call', call.id] })
  }
  unit.audit({ action: 'update', record: ['rehearsals.call', call.id] })
  return { callId: call.id, roomState }
}

/** S4: one draft call published on its own, before it starts. */
export async function publishCall(unit: UnitView, call: Call): Promise<void> {
  if (call.state !== 'draft') refuse('rehearsals.call.not-draft', 'Only a draft call can be published.', { status: 409 })
  const kind = await requireKind(call.kindTermId, true)
  const at = nowMs()
  unit.add(sql`UPDATE rehearsals_calls SET state = 'published', published_at = ${at}, updated_at = ${at} WHERE id = ${call.id} AND state = 'draft' AND starts_at > ${at}`)
    .expect(1, { code: 'rehearsals.call.not-draft', reason: 'This call has started or changed, so it was not published.', remedy: 'Reload it.' })
  unit.announce('rehearsals.call.published', { callId: call.id, productionId: call.productionId, kindSlug: kind.slug, startsAt: call.startsAt, endsAt: call.endsAt, sheetId: null }, { record: ['rehearsals.call', call.id] })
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
  unit.announce('rehearsals.call.cancelled', { callId: call.id, productionId: call.productionId, kindSlug: kind.slug }, { record: ['rehearsals.call', call.id] })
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
