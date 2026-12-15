// The booking fee (BO-15; Box office specification, part 7, "fees"): none unless the theatre sets one.
// It is a `booking_fee` line of its own on the order, set when the booking is made, in its total from
// the first basket, and booking fee income when paid. Changing the tickets later leaves it as it was.
import { sql } from 'drizzle-orm'
import { all, first, useSetting, type UnitView } from '#kit'
import { getPerformance } from '#modules/core'
import { defaultTaxCode } from '#modules/finance'
import type { OwnerEntry } from '#modules/payments'
import { orderLines } from './db/schema'

export const FEES = { key: 'box-office.booking-fee-income' }

/** The fee for a booking with this many paid tickets, sold this way; nothing for none. */
export async function bookingFee(channel: 'online' | 'desk', paidTickets: number): Promise<number> {
  if (paidTickets <= 0) return 0
  if (channel === 'desk' && !await useSetting('box-office.fees.booking-fee-at-desk')) return 0
  const fee = await useSetting('box-office.fees.booking-fee') as number
  return await useSetting('box-office.fees.booking-fee-per') === 'ticket' ? fee * paidTickets : fee
}

/** Adds the fee line to an order being written. */
export function addFeeLine(unit: UnitView, orderId: string, performanceId: string, feeMinor: number): void {
  if (feeMinor <= 0) return
  unit.insertSet(orderLines, [{ orderId, kind: 'booking_fee', performanceId, listMinor: feeMinor, discountMinor: 0, amountMinor: feeMinor, state: 'live' }])
}

interface FeeLine { id: string, performance_id: string, amount_minor: number }

/** An order's live fee lines. */
export function feeLines(orderId: string): Promise<FeeLine[]> {
  return all<FeeLine>("SELECT id, performance_id, amount_minor FROM box_office_order_lines WHERE order_id = ? AND kind = 'booking_fee' AND state = 'live' ORDER BY id", orderId)
}

/** What an order's live fee lines come to. */
export async function feeMinorOf(orderId: string): Promise<number> {
  return (await first<{ n: number }>("SELECT coalesce(sum(amount_minor), 0) AS n FROM box_office_order_lines WHERE order_id = ? AND kind = 'booking_fee' AND state = 'live'", orderId))!.n
}

/** Takes the fee off an order that no longer charges it, such as a reservation let go or made complimentary. */
export function dropFee(unit: UnitView, orderId: string, at: number): void {
  unit.add(sql`UPDATE box_office_order_lines SET state = 'cancelled', updated_at = ${at} WHERE order_id = ${orderId} AND kind = 'booking_fee' AND state = 'live'`)
}

/** What a reservation owes once `offMinor` comes off it: nothing, with the fee taken off, when only the fee would be left. */
export async function owedAfter(unit: UnitView, order: { id: string, total_minor: number }, offMinor: number, at: number): Promise<number> {
  const left = order.total_minor - offMinor
  const fee = await feeMinorOf(order.id)
  if (!fee || left !== fee) return left
  dropFee(unit, order.id, at)
  return 0
}

/** Ledger entries for fee money, by performance and production: -1 credits income when paid, 1 debits it when given back. */
export async function feeEntries(lines: readonly { performance_id: string, amount_minor: number }[], sign: 1 | -1, cap = Infinity): Promise<OwnerEntry[]> {
  const taxCode = await defaultTaxCode()
  const out: OwnerEntry[] = []
  let left = cap
  for (const line of lines) {
    const amount = Math.min(line.amount_minor, left)
    if (amount <= 0) continue
    left -= amount
    out.push({ account: FEES, amountMinor: sign * amount, performanceId: line.performance_id, productionId: (await getPerformance(line.performance_id)).productionId, taxCode })
  }
  return out
}
