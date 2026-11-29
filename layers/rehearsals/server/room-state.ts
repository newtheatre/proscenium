// B4 and B5: a call keeps a copy of its room booking's state, read from Spaces' bookings of its origin
// at the call's own room and time, so lists need no service call. Running it twice changes nothing.
// A room lost tells the schedule's managers once and the people called nothing.
import { sql } from 'drizzle-orm'
import { first, nowMs, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'
import { callWords } from './words'
import type { RoomLostReason, RoomState } from '../shared/states'

interface Copy { state: RoomState, reason: RoomLostReason | null }

const FROM_BOOKING: Record<string, Copy> = {
  requested: { state: 'requested', reason: null },
  confirmed: { state: 'confirmed', reason: null },
  completed: { state: 'confirmed', reason: null },
  declined: { state: 'lost', reason: 'declined' },
  expired: { state: 'lost', reason: 'expired' },
  bumped: { state: 'lost', reason: 'bumped' },
  cancelled: { state: 'lost', reason: 'cancelled' },
  withdrawn: { state: 'lost', reason: 'cancelled' },
}
const GONE: Copy = { state: 'lost', reason: 'cancelled' }

/** The room's state as Spaces holds it now: a live booking at the call's room and time first, else the latest there. */
async function roomNow(call: { id: string, bookable_id: string, starts_at: number, ends_at: number }): Promise<Copy> {
  const row = await first<{ state: string }>(`SELECT state FROM spaces_bookings WHERE origin_type = 'rehearsals.call' AND origin_id = ? AND bookable_id = ? AND starts_at = ? AND ends_at = ?
    ORDER BY state IN ('requested', 'confirmed') DESC, updated_at DESC, id DESC LIMIT 1`, call.id, call.bookable_id, call.starts_at, call.ends_at)
  return row ? FROM_BOOKING[row.state] ?? GONE : GONE
}

export async function followRoom(unit: UnitView, callId: string): Promise<void> {
  const call = await first<{ id: string, production_id: string, bookable_id: string | null, starts_at: number, ends_at: number, room_state: RoomState, room_lost_reason: RoomLostReason | null, state: string }>(
    'SELECT id, production_id, bookable_id, starts_at, ends_at, room_state, room_lost_reason, state FROM rehearsals_calls WHERE id = ?', callId)
  if (!call || !call.bookable_id || (call.state !== 'draft' && call.state !== 'published')) return
  const now = await roomNow({ ...call, bookable_id: call.bookable_id })
  if (now.state === call.room_state && now.reason === call.room_lost_reason) return
  unit.add(sql`UPDATE rehearsals_calls SET room_state = ${now.state}, room_lost_reason = ${now.reason}, updated_at = ${nowMs()}
    WHERE id = ${call.id} AND room_state = ${call.room_state} AND room_lost_reason IS ${call.room_lost_reason} AND bookable_id = ${call.bookable_id}
      AND starts_at = ${call.starts_at} AND ends_at = ${call.ends_at}`)
    .expect(1, { code: 'rehearsals.call.changed', reason: 'The call changed while its room was being followed.' })
  unit.audit({ action: 'update', record: ['rehearsals.call', call.id], detail: { roomState: now.state } })
  if (now.state !== 'lost') return
  unit.announce('rehearsals.call.room-lost', { callId: call.id, productionId: call.production_id, reason: now.reason! }, { record: ['rehearsals.call', call.id] })
  const managers = await holdersOf('rehearsals.schedule.manage', ['rehearsals.call', call.id])
  if (!managers.length) return
  const words = await callWords(call.id)
  await notify(unit, 'rehearsals.manager.room-lost', {
    to: managers,
    variables: { production: words.production, call: words.call, when: words.when, room: words.room, reason: now.reason!, slug: words.slug, callId: call.id },
    dedupeKey: `room-lost:${call.id}:${call.starts_at}:${call.bookable_id}`,
    subject: ['rehearsals.call', call.id],
  })
}
