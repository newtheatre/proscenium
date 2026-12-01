// The bar's part of a payment (tab 3, "One payment for drinks"; tab 4): a bar sale's, or a bar tab's
// (tab-settling.ts). When the money arrives the sale is paid in Payments' own batch and its income
// returned by category (income.ts). When the payment ends without the money, the sale is open again.
import { first, nowMs, refuse, type UnitView } from '#kit'
import type { Part, Settlement } from '#modules/payments'
import { incomeOf } from '../../income'
import { refunded } from '../../refunds'
import { moveForSale } from '../../stock'
import { isTab, releaseTab, settleTab, tabRefunded } from '../../tab-settling'

const NOT_WAITING = { code: 'bar.sale.not-waiting', reason: 'This bar sale is no longer waiting for this payment.' }

interface SaleRow { id: string, state: string, intent_id: string | null, total_minor: number, opening_id: string, performance_id: string | null, production_id: string | null }

const saleFor = (part: Part) => first<SaleRow>(
  `SELECT s.id, s.state, s.intent_id, s.total_minor, s.opening_id, o.performance_id, p.production_id
     FROM bar_sales s JOIN bar_openings o ON o.id = s.opening_id LEFT JOIN core_performances p ON p.id = o.performance_id WHERE s.id = ?`,
  part.record,
)

export default {
  async settle(unit: UnitView, part: Part) {
    if (isTab(part.record)) return await settleTab(unit, part)
    const sale = await saleFor(part)
    if (!sale || sale.state !== 'awaiting_payment' || sale.intent_id !== part.intentId || sale.total_minor !== part.amountMinor)
      refuse(NOT_WAITING.code, NOT_WAITING.reason, { status: 409 })
    const at = nowMs()
    unit.add({
      sql: "UPDATE bar_sales SET state = 'paid', part_id = ?, paid_at = ?, updated_at = ? WHERE id = ? AND state = 'awaiting_payment' AND intent_id = ? AND total_minor = ?",
      params: [part.id, at, at, sale!.id, part.intentId, part.amountMinor],
    }).expect(1, NOT_WAITING)
    // Its lines take stock from the outlet's location, by the recipes current now (never blocking).
    await moveForSale(unit, sale!.id)
    unit.announce('bar.sale.paid', { saleId: sale!.id, openingId: sale!.opening_id }, { record: ['bar.sale', sale!.id] })
    return await incomeOf('s.id = ?', sale!.id)
  },

  // The money has gone back: the refund's reversals succeed and the income comes off (BAR-19).
  async refunded(unit: UnitView, part: Part, refund: { id: string, amountMinor: number, by: string | null }) {
    if (isTab(part.record)) return await tabRefunded(unit, part, refund)
    const sale = await saleFor(part)
    if (!sale) throw new Error(`No bar sale ${part.record} for payment part ${part.id}`)
    return await refunded(unit, sale.id, refund, { where: { productionId: sale.production_id, performanceId: sale.performance_id } })
  },

  // The payment did not complete: the sale is open again with its lines, to change or pay again.
  release(unit: UnitView, part: Part) {
    if (isTab(part.record)) return releaseTab(unit, part)
    unit.add({ sql: "UPDATE bar_sales SET state = 'open', intent_id = NULL, updated_at = ? WHERE id = ? AND state = 'awaiting_payment' AND intent_id = ?", params: [nowMs(), part.record, part.intentId] })
  },
} satisfies Settlement
