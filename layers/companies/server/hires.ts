// CO-14 and rule E3: the Spaces bookings a hire is for. Companies keeps only the link; the times and
// states are read through companies.hire-source each time, so a change in Spaces shows at once.
import { z } from 'zod'
import { all, newId, nowMs, refuse, usePoint } from '#kit'
import type { Actor, UnitOfWork } from '#kit'
import type { HireBooking, HireSource } from './points/hire-source'

interface Hire { id: string, kind: string, state: string }

export const hireLinkInput = z.object({ bookingId: z.string().min(1).max(100) }) // not-policy: an id's bound
export const hireSearchInput = z.object({ q: z.string().max(80).default('') }) // not-policy: a search box's bound

/** The contributor, or null while no module offers room bookings (then calls stand in, E3). */
export async function hireSource(): Promise<HireSource | null> {
  const [source] = await usePoint<HireSource>('companies.hire-source')
  return source?.value ?? null
}

/** The bookings linked to the engagement, soonest first, as their owner has them now. */
export async function hireBookings(engagementId: string, source: HireSource | null): Promise<HireBooking[]> {
  if (!source) return []
  const ids = await all<{ id: string }>('SELECT booking_id AS id FROM companies_hire_bookings WHERE engagement_id = ?', engagementId)
  return source.bookings(ids.map(r => r.id))
}

function requireOpenHire(engagement: Hire): void {
  if (engagement.kind !== 'hire') refuse('companies.hire.not-hire', 'Only a hire is for room bookings.', { status: 422 })
  if (engagement.state === 'cancelled' || engagement.state === 'settled')
    refuse('companies.engagement.wrong-state', `This engagement is ${engagement.state}, so its bookings stay as they are.`, { status: 409 })
}

const COUNTED = new Set(['confirmed', 'completed'])

/** E4: whether every live booking of the hire has ended; unknown, so not yet, while no module offers bookings. */
export async function bookingsEnded(engagementId: string, source: HireSource | null, at: number): Promise<boolean> {
  const linked = await all<{ id: string }>('SELECT booking_id AS id FROM companies_hire_bookings WHERE engagement_id = ? LIMIT 1', engagementId)
  if (!linked.length) return true
  if (!source) return false
  return (await hireBookings(engagementId, source)).filter(b => b.state === 'requested' || COUNTED.has(b.state)).every(b => b.endsAt < at)
}

/** The hours of the hire's confirmed bookings, or null when it has none linked (then its calls count). */
export async function bookedHoursMs(engagementId: string): Promise<number | null> {
  const booked = (await hireBookings(engagementId, await hireSource())).filter(b => COUNTED.has(b.state))
  return booked.length ? booked.reduce((ms, b) => ms + b.endsAt - b.startsAt, 0) : null
}

/** A room booking linked to the hire; a booking belongs to one hire at a time. */
export async function linkBooking(unit: UnitOfWork, actor: Actor, engagement: Hire, bookingId: string): Promise<void> {
  requireOpenHire(engagement)
  const source = await hireSource()
  if (!source) refuse('companies.hire.no-source', 'Room bookings are not in use here.', { status: 409, remedy: 'Put the hire\'s calls on its schedule instead.' })
  if (!await source!.mayLink(bookingId, actor))
    refuse('companies.hire.booking', 'That booking cannot be linked: it has ended, been called off, or is not yours to manage.', { status: 422, remedy: 'Choose another booking.' })
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO companies_hire_bookings (id, engagement_id, booking_id, created_at, updated_at)
          SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM companies_hire_bookings WHERE booking_id = ?)`,
    params: [newId('cphb'), engagement.id, bookingId, at, at, bookingId],
  }).expect(1, { code: 'companies.hire.linked', reason: 'That booking is already linked to a hire.', remedy: 'Unlink it there first.' })
  unit.audit({ action: 'update', record: ['companies.engagement', engagement.id], detail: { booking: bookingId } })
}

/** The link taken off; the booking itself stays in Spaces. */
export function unlinkBooking(unit: UnitOfWork, engagement: Hire, bookingId: string): void {
  requireOpenHire(engagement)
  unit.add({ sql: 'DELETE FROM companies_hire_bookings WHERE engagement_id = ? AND booking_id = ?', params: [engagement.id, bookingId] })
    .expect(1, { code: 'companies.hire.not-linked', reason: 'That booking is not linked to this hire.', remedy: 'Reload the page to see its bookings.' })
  unit.audit({ action: 'update', record: ['companies.engagement', engagement.id], detail: { unlinked: bookingId } })
}
