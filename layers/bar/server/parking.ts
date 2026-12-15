// Parked bar sales (BAR-15; tab 3, "open: parked"): a basket set aside, still open, under a term of
// bar.park-label or the opening's next number, so the next customer can be served. Anyone selling at
// the outlet may recall it, once; closing the opening voids it with the other open sales.
import { z } from 'zod'
import { all, first, nowMs, refuse, requireAbility, useContext, type UnitView } from '#kit'
import { operatingDayOf } from '#modules/core'
import { refuseLastNight } from './openings'
import { panelInput, writeBasket, type PanelInput } from './selling'

const id = z.string().min(1).max(64) // not-policy: an id's length

export const parkInput = z.object({
  basket: panelInput,
  label: z.union([z.object({ termId: id }).strict(), z.object({ numbered: z.literal(true) }).strict()]),
}).strict()

const NOT_PARKED = { code: 'bar.sale.not-parked', reason: 'This bar sale is no longer parked: someone else may have recalled it.', remedy: 'Look at the parked sales again.' }

export async function parkSale(unit: UnitView, input: z.infer<typeof parkInput>): Promise<{ saleId: string }> {
  const basket = await writeBasket(unit, input.basket, { expect: 'any' })
  const at = nowMs()
  const termId = 'termId' in input.label ? input.label.termId : null
  if (termId && !await first('SELECT 1 FROM core_terms WHERE id = ? AND vocabulary_key = \'bar.park-label\' AND retired_at IS NULL', termId))
    refuse('bar.park.label-unknown', 'That is not a name for a parked sale.', { status: 422, remedy: 'Choose one from the list, or number it.' })
  unit.add({
    sql: `UPDATE bar_sales SET parked_at = ?, park_label_term = ?, updated_at = ?,
            park_number = CASE WHEN ? IS NULL THEN (SELECT coalesce(max(park_number), 0) + 1 FROM bar_sales WHERE opening_id = ?) END
          WHERE id = ? AND state = 'open' AND parked_at IS NULL`,
    params: [at, termId, at, termId, basket.openingId, basket.saleId],
  }).expect(1, { code: 'bar.sale.not-open', reason: 'This bar sale cannot be parked now.', remedy: 'Start a new sale.' })
  unit.audit({ action: 'state', record: ['bar.sale', basket.saleId], detail: { to: 'parked' } })
  return { saleId: basket.saleId }
}

interface LineRow { sale_id: string, id: string, variant_id: string, quantity: number, discount_minor: number, discount_reason_term: string | null }
interface PickRow { sale_line_id: string, group_id: string, option_id: string | null, mixer_variant_id: string | null }
export interface ParkedSale { id: string, label: string | null, number: number | null, totalMinor: number, parkedAt: number, basket: Omit<PanelInput, 'expectedTotalMinor'> }

/** The basket again, as the panel sends it: each line's size, quantity, picks and discount. */
async function basketsOf(sales: { id: string, outletId: string, clientKey: string }[]): Promise<Map<string, ParkedSale['basket']>> {
  const ids = JSON.stringify(sales.map(s => s.id))
  const lines = await all<LineRow>('SELECT sale_id, id, variant_id, quantity, discount_minor, discount_reason_term FROM bar_sale_lines WHERE sale_id IN (SELECT value FROM json_each(?)) ORDER BY created_at, id', ids)
  const picks = await all<PickRow>('SELECT sale_line_id, group_id, option_id, mixer_variant_id FROM bar_sale_line_choices WHERE sale_line_id IN (SELECT id FROM bar_sale_lines WHERE sale_id IN (SELECT value FROM json_each(?)))', ids)
  const out = new Map(sales.map(s => [s.id, { outletId: s.outletId, clientKey: s.clientKey, lines: [] as PanelInput['lines'] }]))
  for (const l of lines) {
    const choices = picks.filter(p => p.sale_line_id === l.id).map(p => ({ groupId: p.group_id, key: (p.option_id ?? p.mixer_variant_id)! }))
    const discount = l.discount_reason_term ? { amountMinor: l.discount_minor, reasonTermId: l.discount_reason_term } : undefined
    out.get(l.sale_id)!.lines.push({ variantId: l.variant_id, quantity: l.quantity, ...(choices.length ? { choices } : {}), ...(discount ? { discount } : {}) })
  }
  return out
}

/** The parked sales of the outlet's open opening, oldest first; none from an earlier show night, which cannot be recalled. */
export async function parkedAt(outletId: string): Promise<ParkedSale[]> {
  await requireAbility(useContext().actor, 'bar.sale.sell', ['bar.outlet', outletId])
  const rows = await all<{ id: string, client_key: string, label: string | null, number: number | null, total_minor: number, parked_at: number }>(
    `SELECT s.id, s.client_key, t.label, s.park_number AS number, s.total_minor, s.parked_at
       FROM bar_sales s JOIN bar_openings o ON o.id = s.opening_id LEFT JOIN core_terms t ON t.id = s.park_label_term
      WHERE o.outlet_id = ? AND o.state = 'open' AND o.operating_day >= ? AND s.state = 'open' AND s.parked_at IS NOT NULL ORDER BY s.parked_at, s.id`,
    outletId, await operatingDayOf(nowMs()),
  )
  const baskets = await basketsOf(rows.map(r => ({ id: r.id, outletId, clientKey: r.client_key })))
  return rows.map(r => ({ id: r.id, label: r.label, number: r.number, totalMinor: r.total_minor, parkedAt: r.parked_at, basket: baskets.get(r.id)! }))
}

/** Takes a parked sale back to the till, once: the panel then carries on with its basket and key. */
export async function recallSale(unit: UnitView, saleId: string): Promise<{ basket: ParkedSale['basket'] }> {
  const sale = await first<{ outlet_id: string, client_key: string, operating_day: string }>('SELECT o.outlet_id, s.client_key, o.operating_day FROM bar_sales s JOIN bar_openings o ON o.id = s.opening_id WHERE s.id = ?', saleId)
  if (!sale) refuse(NOT_PARKED.code, NOT_PARKED.reason, { status: 404, remedy: NOT_PARKED.remedy })
  await requireAbility(useContext().actor, 'bar.sale.sell', ['bar.outlet', sale!.outlet_id])
  await refuseLastNight(sale!.operating_day, nowMs())
  unit.add({
    sql: "UPDATE bar_sales SET parked_at = NULL, park_label_term = NULL, park_number = NULL, updated_at = ? WHERE id = ? AND state = 'open' AND parked_at IS NOT NULL",
    params: [nowMs(), saleId],
  }).expect(1, NOT_PARKED)
  unit.audit({ action: 'state', record: ['bar.sale', saleId], detail: { to: 'recalled' } })
  const baskets = await basketsOf([{ id: saleId, outletId: sale!.outlet_id, clientKey: sale!.client_key }])
  return { basket: baskets.get(saleId)! }
}
