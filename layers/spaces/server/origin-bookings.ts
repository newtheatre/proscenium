// Bookings another module's record makes and owns (SP-37, spec part 4): asked for, moved and given
// up in that module's unit, so its record and the room diary are saved together or not at all. The
// booking's own screens refuse them (actingOn); the owner changes them here.
import { sql } from 'drizzle-orm'
import { nowMs, type Actor, type UnitView } from '#kit'
import { bookingsOfOrigin, changeTime, history, insertBooking, moveBooking, requireBookable, type Booking } from './bookings'
import { checkRequest, refuseVerdict, requestBooking, type RequestInput, type Verdict } from './rules'

export interface Origin { type: string, id: string }
export type OriginRequest = RequestInput & { origin: Origin }
export interface OriginAnswer { bookingId: string, state: 'confirmed' | 'requested', verdict: Verdict }

/** The same room, time and purpose: nothing to ask again. */
const sameSlot = (b: Booking, input: OriginRequest) => b.bookableId === input.bookableId && b.startsAt === input.startsAt && b.endsAt === input.endsAt && b.purposeId === input.purposeId

function retitle(unit: UnitView, booking: Booking, title: string, actor: string | null): void {
  if (booking.title === title) return
  const at = nowMs()
  unit.add(sql`UPDATE spaces_bookings SET title = ${title}, updated_at = ${at} WHERE id = ${booking.id} AND state IN ('requested', 'confirmed')`)
    .expect(1, { code: 'spaces.booking.changed', reason: 'This room booking changed just now, so nothing was saved.', remedy: 'Reload it and try again.' })
  history(unit, booking.id, 'changed', actor, at, { detail: { details: true } })
}

/** B1 for the owner: a booking or a request under every rule, carrying the origin. A refusal throws with Spaces' code and nearest free time. */
export function requestBookingOfOrigin(unit: UnitView, actor: Actor, input: OriginRequest): Promise<OriginAnswer> {
  return requestBooking(unit, actor, input)
}

const kept = (b: Booking): OriginAnswer => ({
  bookingId: b.id,
  state: b.state as 'confirmed' | 'requested',
  verdict: { outcome: b.state === 'confirmed' ? 'confirm' : 'request', external: false, blockers: [], waiting: 0, overridden: [] },
})

/** X2 and X3 for a Confirmed booking: moved at once where no decision is needed, else a request that replaces it. */
async function moveConfirmed(unit: UnitView, actor: Actor, confirmed: Booking, input: OriginRequest): Promise<OriginAnswer> {
  const by = actor.accountId ?? null
  const verdict = await checkRequest(actor, { ...input, replaces: confirmed.id })
  if (verdict.outcome === 'refused') refuseVerdict(verdict)
  const bookable = await requireBookable(input.bookableId)
  if (verdict.outcome === 'confirm' && confirmed.purposeId === input.purposeId) {
    changeTime(unit, confirmed, { bookable, startsAt: input.startsAt, endsAt: input.endsAt }, by)
    retitle(unit, confirmed, input.title, by)
    return { bookingId: confirmed.id, state: 'confirmed', verdict }
  }
  const bookingId = insertBooking(unit, {
    bookable, purposeId: input.purposeId, startsAt: input.startsAt, endsAt: input.endsAt, state: 'requested', bookedFor: input.bookedFor ?? actor.accountId!, requestedBy: by!,
    title: input.title, notes: input.notes ?? null, attendees: input.attendees ?? null, productionId: input.productionId ?? null, origin: input.origin,
    replacesId: confirmed.id, bumps: !!verdict.bumps,
  }, by)
  return { bookingId, state: 'requested', verdict }
}

/**
 * B2 for the owner: the origin's room, time or title changes. A request still waiting for an old
 * slot is withdrawn. A Confirmed booking moves (moveConfirmed); with nothing live, the room is asked
 * for afresh. The same slot only takes the new title.
 */
export async function changeBookingOfOrigin(unit: UnitView, actor: Actor, input: OriginRequest): Promise<OriginAnswer> {
  const live = await bookingsOfOrigin(input.origin)
  const by = actor.accountId ?? null
  const confirmed = live.find(b => b.state === 'confirmed') ?? null
  const waiting = live.filter(b => b.state === 'requested')
  const current = waiting.find(b => sameSlot(b, input)) ?? (confirmed && !waiting.length && sameSlot(confirmed, input) ? confirmed : null)
  for (const b of waiting.filter(b => b.id !== current?.id)) moveBooking(unit, b, { to: 'withdrawn', actor: by, reason: 'origin-removed' })
  if (current) {
    retitle(unit, current, input.title, by)
    return kept(current)
  }
  return confirmed ? moveConfirmed(unit, actor, confirmed, input) : requestBookingOfOrigin(unit, actor, input)
}

/** B3 for the owner: its Confirmed bookings ahead are cancelled and its requests withdrawn, with reason origin-removed. */
export async function cancelBookingsOfOrigin(unit: UnitView, origin: Origin, actor: string | null): Promise<number> {
  const at = nowMs()
  const live = (await bookingsOfOrigin(origin)).filter(b => b.endsAt > at)
  for (const b of live) {
    if (b.state === 'requested') moveBooking(unit, b, { to: 'withdrawn', actor, reason: 'origin-removed' })
    else moveBooking(unit, b, { to: 'cancelled', actor, reason: 'origin-removed', where: sql`ends_at > ${at}`, payload: { reason: 'origin-removed', late: false } })
  }
  return live.length
}
