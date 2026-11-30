// A sale that totals zero (BAR-20; tab 3, "open to paid, total zero"): tap water, or a staff drink on
// a zero price list. It goes from open to paid in one batch with its stock moved, and no payment or
// posting, since no money moved.
import { nowMs, useContext, type UnitView } from '#kit'
import { recordChecked, writeBasket } from './selling'
import { moveForBasket } from './stock'

const SALE_GONE = { code: 'bar.sale.not-open', reason: 'This bar sale is already being paid for, or has finished.', remedy: 'Start a new sale.' }

export async function completeFree(unit: UnitView, value: unknown): Promise<{ saleId: string }> {
  const basket = await writeBasket(unit, value, { channel: 'desk', expect: 'free' })
  const at = nowMs()
  unit.add({
    sql: "UPDATE bar_sales SET state = 'paid', paid_at = ?, updated_at = ? WHERE id = ? AND state = 'open' AND total_minor = 0",
    params: [at, at, basket.saleId],
  }).expect(1, SALE_GONE)
  const by = useContext().actor.accountId ?? null
  recordChecked(unit, basket, by, at)
  // The lines are written in this batch, so their movements are worked out from the basket itself.
  await moveForBasket(unit, basket, by!, at)
  unit.announce('bar.sale.paid', { saleId: basket.saleId, openingId: basket.openingId }, { record: ['bar.sale', basket.saleId] })
  unit.audit({ action: 'create', record: ['bar.sale', basket.saleId], detail: { outletId: basket.outletId, totalMinor: 0 } })
  return { saleId: basket.saleId }
}
