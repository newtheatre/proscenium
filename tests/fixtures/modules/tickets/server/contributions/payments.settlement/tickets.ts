// A fixture settlement handler: an order is paid if it is still held, and its income is split
// between earned and deferred, tagged with its performance.
import { first, refuse, type UnitView } from '#kit'
import type { OwnerEntry, Part, Payer, Settlement } from '#modules/payments'

async function order(id: string) {
  return first<{ amount_minor: number, deferred_minor: number, performance_id: string | null }>('SELECT * FROM tickets_orders WHERE id = ?', id)
}

// The code its tickets sell at, as a test sets it: none unless named.
const taxCode = () => (globalThis as { ticketsTaxCode?: string }).ticketsTaxCode

function entries(o: { amount_minor: number, deferred_minor: number, performance_id: string | null }, sign: number): OwnerEntry[] {
  const out: OwnerEntry[] = []
  const earned = o.amount_minor - o.deferred_minor
  if (earned) out.push({ account: { key: 'tickets.income' }, amountMinor: sign * earned, performanceId: o.performance_id, taxCode: taxCode() })
  if (o.deferred_minor) out.push({ account: { key: 'tickets.deferred' }, amountMinor: sign * o.deferred_minor, performanceId: o.performance_id, taxCode: taxCode() })
  return out
}

export default {
  async settle(unit: UnitView, part: Part) {
    // Who paid for which line of a split sale, for the till's test to see.
    ;(globalThis as { ticketsSplits?: Part['splits'] }).ticketsSplits = part.splits
    unit.add({ sql: "UPDATE tickets_orders SET state = 'paid' WHERE id = ? AND state = 'held'", params: [part.record] })
      .expect(1, { code: 'tickets.order.gone', reason: 'This order is no longer held.' })
    const o = await order(part.record)
    if (!o) throw new Error('no such order')
    return entries(o, -1)
  },
  async refunded(_unit: UnitView, part: Part, refund: { amountMinor: number }) {
    const o = await order(part.record)
    return [{ account: { key: 'tickets.income' }, amountMinor: refund.amountMinor, performanceId: o?.performance_id ?? null, taxCode: taxCode() }]
  },
  // Kept after all: an order paid since refuses, as its money really is owed back; any other is income.
  async kept(unit: UnitView, part: Part) {
    const o = await first<{ amount_minor: number, deferred_minor: number, performance_id: string | null, state: string }>('SELECT * FROM tickets_orders WHERE id = ?', part.record)
    if (!o) throw new Error('no such order')
    if (o.state === 'paid') refuse('tickets.order.paid', 'This order was paid another way.', { status: 409 })
    unit.add({ sql: "UPDATE tickets_orders SET state = 'kept' WHERE id = ? AND state <> 'paid'", params: [part.record] })
      .expect(1, { code: 'tickets.order.paid', reason: 'This order was paid another way.' })
    return entries(o, -1)
  },
  // Who paid for an order, as a test sets it: nobody unless named.
  payer(record: string) {
    return (globalThis as { ticketsPayers?: Record<string, Payer> }).ticketsPayers?.[record] ?? null
  },
  release(unit: UnitView, part: Part) {
    unit.add({ sql: "UPDATE tickets_orders SET state = 'released', releases = releases + 1 WHERE id = ? AND state = 'held'", params: [part.record] })
  },
} satisfies Settlement
