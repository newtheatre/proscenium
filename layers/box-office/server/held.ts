// Ticket money still held for a cancelled performance (ruling of 2 December 2026, after-sale review L2).
// An exchange offered on a cancellation keeps paid bookings, and their money stays in deferred income,
// which only a performance that took place is recognised from. Staff refund everyone still booked, or
// keep the money as ticket income for the performance, through the same posting as recognition.
import { all, refuse, today, useSetting, type UnitView } from '#kit'
import { getPerformance, listPerformances } from '#modules/core'
import { balances } from '#modules/finance'
import { recognise } from './recognition'
import { say, sayMoney } from './orders'

const DEFERRED = 'box-office.deferred-ticket-income'

export interface Held { heldMinor: number, currency: string, bookings: number, cancelled: boolean }

/** Bookings with live tickets for the performance, paid and kept after it was cancelled. */
async function keptBookings(performanceId: string): Promise<string[]> {
  return (await all<{ id: string }>(`SELECT id FROM box_office_orders WHERE state = 'confirmed'
    AND id IN (SELECT order_id FROM box_office_order_lines WHERE performance_id = ? AND kind = 'ticket' AND state = 'live') ORDER BY id`, performanceId)).map(r => r.id)
}

/** What is still deferred for one performance; a liability's balance is a credit, so it is turned round. */
async function deferredFor(performanceId: string): Promise<{ heldMinor: number, currency: string } | null> {
  const owed = (await balances({ systemKeys: [DEFERRED], performanceId })).find(b => b.balanceMinor !== 0)
  return owed ? { heldMinor: -owed.balanceMinor, currency: owed.currency } : null
}

async function deferredOrNothing(performanceId: string): Promise<{ heldMinor: number, currency: string }> {
  return await deferredFor(performanceId) ?? { heldMinor: 0, currency: await useSetting('core.locale.currency') as string }
}

export async function heldFor(performanceId: string): Promise<Held> {
  const performance = await getPerformance(performanceId)
  const owed = await deferredOrNothing(performanceId)
  return { ...owed, bookings: (await keptBookings(performanceId)).length, cancelled: performance.state === 'cancelled' }
}

/** Cancelled performances, cancelled before `before`, that still hold ticket money: for the period close. */
export async function heldForCancelled(before: number): Promise<{ performanceId: string, startsAt: number, heldMinor: number, currency: string }[]> {
  const sold = new Set((await all<{ performance_id: string }>('SELECT performance_id FROM box_office_performance_sales')).map(r => r.performance_id))
  const out = []
  for (const p of await listPerformances({ state: 'cancelled' })) {
    if (!sold.has(p.id) || (p.cancelledAt ?? 0) >= before) continue
    const owed = await deferredFor(p.id)
    if (owed && owed.heldMinor > 0) out.push({ performanceId: p.id, startsAt: p.startsAt, ...owed })
  }
  return out
}

/** Refuses unless the performance is cancelled and holds what the screen showed (decision 0004). */
async function settled(performanceId: string, expectedMinor: number): Promise<{ productionId: string, heldMinor: number, currency: string }> {
  const performance = await getPerformance(performanceId)
  if (performance.state !== 'cancelled') refuse('box-office.held.not-cancelled', 'This performance is going ahead, so the money for it is held until it takes place.', { status: 409 })
  const owed = await deferredOrNothing(performanceId)
  if (owed.heldMinor !== expectedMinor) {
    refuse('box-office.held.changed', `The money held for this performance is now ${await sayMoney(owed.heldMinor, owed.currency)}, not ${await sayMoney(expectedMinor, owed.currency)}.`, { status: 409, remedy: 'Check the figure again, then choose.' })
  }
  return { productionId: performance.productionId, ...owed }
}

/** Keeps the money as ticket income for the performance. The posting's key stops two presses at once posting twice. */
export async function keepHeld(unit: UnitView, performanceId: string, expectedMinor: number): Promise<number> {
  const owed = await settled(performanceId, expectedMinor)
  if (owed.heldMinor <= 0) refuse('box-office.held.nothing', 'No money is held for this performance.', { status: 409 })
  const due = { performanceId, productionId: owed.productionId, deferredMinor: owed.heldMinor, currency: owed.currency }
  await recognise(unit, due, `box-office:performance:${performanceId}:kept:${owed.heldMinor}:${await today()}`)
  unit.audit({ action: 'update', record: ['core.performance', performanceId], detail: { heldKept: owed.heldMinor } })
  return owed.heldMinor
}

/** Cancels and refunds in full every booking still holding tickets for the performance, one job each. */
export async function refundHeld(unit: UnitView, performanceId: string, expectedMinor: number): Promise<{ bookings: number }> {
  await settled(performanceId, expectedMinor)
  const bookings = await keptBookings(performanceId)
  if (!bookings.length) refuse('box-office.held.no-bookings', 'No booking for this performance is left to refund.', { status: 409, remedy: 'Keep the money as ticket income instead.' })
  for (const orderId of bookings) unit.enqueue('box-office.cancel-order', { orderId, performanceId, what: say('box-office.email.what.cancelled') })
  unit.audit({ action: 'update', record: ['core.performance', performanceId], detail: { heldRefunded: expectedMinor, bookings: bookings.length } })
  return { bookings: bookings.length }
}
