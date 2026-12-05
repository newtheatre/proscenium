// Refunding a paid bar sale (Bar specification, tab 4, "Refunding a paid bar sale"). Asking writes one
// reversal per line, which holds the quantity and amount against the line, and asks Payments to refund
// the bar's part of the payment, in one batch. Income moves only when Payments says the money has gone
// back; a refund that fails or is declined lets go of what it held. A paid sale is never edited.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, first, moneyInWords, newId, nowMs, refuse, type UnitView } from '#kit'
import { accountLabel, assertTerm } from '#modules/core'
import { defaultTaxCode } from '#modules/finance'
import { requestRefund } from '#modules/payments'
import type { OwnerEntry } from '#modules/payments'
import { saleReversals, STOCK_OUTCOMES } from './db/schema'
import { returnForRefund } from './stock'
import { quantityRefundMinor } from '../shared/refund-share'

export const REASONS = 'bar.refund-reason'
const INCOME = { key: 'bar.income' }

export interface SaleLine {
  id: string
  label: string
  quantity: number
  unitMinor: number
  amountMinor: number
  /** What refunds hold or have taken, failed ones aside. */
  reversedQuantity: number
  reversedMinor: number
  /**
   * Whether what was sold can go back on the shelf: its size's recipe is only things counted as
   * themselves (a can, a packet) or whole packs. A poured drink, or one made with a choice, cannot.
   */
  packaged: boolean
  reversals: { id: string, state: 'requested' | 'succeeded' | 'failed', quantity: number, amountMinor: number, reason: string, stockOutcome: string, at: number }[]
}

export interface SaleDetail {
  id: string
  reference: string
  state: 'open' | 'awaiting_payment' | 'on_tab' | 'paid' | 'void'
  totalMinor: number
  currency: string
  outlet: string
  openingId: string
  operatingDay: string
  soldBy: string
  at: number
  paidAt: number | null
  intentId: string | null
  lines: SaleLine[]
}

const LABEL = "CASE WHEN v.name = 'Each' THEN p.name ELSE p.name || ', ' || v.name END"
// A charged sale is stored awaiting_payment with its tab (tabs.ts); people see it as on a tab.
const STATE = "CASE WHEN s.state = 'awaiting_payment' AND s.tab_id IS NOT NULL THEN 'on_tab' ELSE s.state END"

export async function saleByReference(reference: string): Promise<SaleDetail | null> {
  const sale = await first<Omit<SaleDetail, 'lines' | 'soldBy'> & { soldById: string | null }>(
    `SELECT s.id, s.reference, ${STATE} AS state, s.total_minor AS totalMinor, s.currency, t.name AS outlet, s.opening_id AS openingId,
            o.operating_day AS operatingDay, s.sold_by AS soldById, s.created_at AS at, s.paid_at AS paidAt, s.intent_id AS intentId
       FROM bar_sales s JOIN bar_openings o ON o.id = s.opening_id JOIN bar_outlets t ON t.id = o.outlet_id
      WHERE s.reference = ?`,
    reference,
  )
  if (!sale) return null
  const lines = await all<Omit<SaleLine, 'reversals' | 'packaged'> & { packaged: number }>(
    `SELECT l.id, ${LABEL} || coalesce(' · ' || (SELECT group_concat(c.label, ', ') FROM bar_sale_line_choices c WHERE c.sale_line_id = l.id), '') AS label, l.quantity, l.unit_minor AS unitMinor, l.amount_minor AS amountMinor,
            coalesce((SELECT sum(r.quantity) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state <> 'failed'), 0) AS reversedQuantity,
            coalesce((SELECT sum(r.amount_minor) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state <> 'failed'), 0) AS reversedMinor,
            (EXISTS (SELECT 1 FROM bar_recipe_lines r WHERE r.variant_id = l.variant_id)
              AND NOT EXISTS (SELECT 1 FROM bar_recipe_lines r LEFT JOIN bar_stock_items i ON i.id = r.stock_item_id
                               WHERE r.variant_id = l.variant_id AND (i.id IS NULL OR (i.base_unit <> 'each' AND r.quantity % i.pack_size <> 0)))) AS packaged
       FROM bar_sale_lines l JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id
      WHERE l.sale_id = ? ORDER BY l.created_at, l.id`,
    sale.id,
  )
  const reversals = await all<SaleLine['reversals'][number] & { lineId: string }>(
    `SELECT r.id, r.sale_line_id AS lineId, r.state, r.quantity, r.amount_minor AS amountMinor, term.label AS reason, r.stock_outcome AS stockOutcome, r.created_at AS at
       FROM bar_sale_reversals r JOIN bar_sale_lines l ON l.id = r.sale_line_id LEFT JOIN core_terms term ON term.id = r.reason_term
      WHERE l.sale_id = ? ORDER BY r.created_at, r.id`,
    sale.id,
  )
  const { soldById, ...rest } = sale
  return {
    ...rest,
    soldBy: soldById ? await accountLabel(soldById) : '',
    lines: lines.map(l => ({ ...l, packaged: !!l.packaged, reversals: reversals.filter(r => r.lineId === l.id).map(({ lineId: _, ...r }) => r) })),
  }
}

export const salesFilters = z.object({
  q: z.string().trim().max(20).optional(), // not-policy: a reference's length, with room
  outlet: z.string().min(1).max(64).optional(), // not-policy: an id's length
  state: z.enum(['open', 'awaiting_payment', 'on_tab', 'paid', 'void']).optional(),
  refunded: z.enum(['yes']).optional(),
  opening: z.string().min(1).max(64).optional(), // not-policy: an id's length
}).strict()

export interface SaleRow { reference: string, at: number, outlet: string, items: number, totalMinor: number, refundedMinor: number, state: SaleDetail['state'] }

const PAGE = 100 // not-policy: one screen of sales

/** Bar sales, newest first. */
export async function listSales(filters: z.infer<typeof salesFilters>, limit = PAGE): Promise<SaleRow[]> {
  const q = filters.q ? `%${filters.q.toUpperCase()}%` : null
  return await all<SaleRow>(
    `SELECT s.reference, s.created_at AS at, t.name AS outlet, s.total_minor AS totalMinor, ${STATE} AS state,
            coalesce((SELECT sum(quantity) FROM bar_sale_lines WHERE sale_id = s.id), 0) AS items,
            coalesce((SELECT sum(r.amount_minor) FROM bar_sale_reversals r JOIN bar_sale_lines l ON l.id = r.sale_line_id WHERE l.sale_id = s.id AND r.state = 'succeeded'), 0) AS refundedMinor
       FROM bar_sales s JOIN bar_openings o ON o.id = s.opening_id JOIN bar_outlets t ON t.id = o.outlet_id
      WHERE (? IS NULL OR s.reference LIKE ?) AND (? IS NULL OR o.outlet_id = ?) AND (? IS NULL OR ${STATE} = ?) AND (? IS NULL OR s.opening_id = ?)
        AND (? IS NULL OR EXISTS (SELECT 1 FROM bar_sale_reversals r JOIN bar_sale_lines l ON l.id = r.sale_line_id WHERE l.sale_id = s.id AND r.state <> 'failed'))
      ORDER BY s.created_at DESC, s.id DESC LIMIT ?`,
    q, q, filters.outlet ?? null, filters.outlet ?? null, filters.state ?? null, filters.state ?? null, filters.opening ?? null, filters.opening ?? null, filters.refunded ?? null, limit,
  )
}

export const refundInput = z.object({
  // Each line refunded: a quantity of what was sold, or with quantity 0 a goodwill amount.
  lines: z.array(z.object({
    lineId: z.string().min(1).max(64), // not-policy: an id's length
    quantity: z.number().int().min(0).max(99), // not-policy: one line's quantity
    goodwillMinor: z.number().int().min(1).optional(),
  }).strict()).min(1).max(50), // not-policy: one sale's lines
  reasonTermId: z.string().min(1).max(64), // not-policy: an id's length
  stockOutcome: z.enum(STOCK_OUTCOMES),
  // The amount on the button the seller pressed.
  expectedTotalMinor: z.number().int().min(1),
}).strict()
export type RefundInput = z.infer<typeof refundInput>

const TOO_MUCH = { code: 'bar.refund.too-much', reason: 'That is more than is left to refund on this sale.', remedy: 'Refresh the sale and choose again.' }

/** Asks for a refund of a paid sale: the reversals and Payments' refund in one batch. */
export async function refundSale(unit: UnitView, reference: string, input: RefundInput, by: string | null): Promise<{ refundId: string, state: 'requested' | 'approved', amountMinor: number }> {
  const sale = await saleByReference(reference)
  if (!sale) refuse('core.not-found', 'There is no such bar sale.', { status: 404 })
  if (sale!.state !== 'paid') refuse('bar.refund.not-paid', 'Only a paid bar sale can be refunded.', { status: 409 })
  // A sale paid through a bar tab is refunded against the tab's part, or the part of the tab it was joined to.
  const part = await first<{ part_id: string | null }>(
    `SELECT coalesce(s.part_id, t.part_id, (SELECT j.part_id FROM bar_tabs j WHERE j.id = t.joined_to)) AS part_id
       FROM bar_sales s LEFT JOIN bar_tabs t ON t.id = s.tab_id WHERE s.id = ?`,
    sale!.id,
  )
  if (!part?.part_id) refuse('bar.refund.not-paid', 'Only a paid bar sale can be refunded.', { status: 409 })

  const byId = new Map(sale!.lines.map(l => [l.id, l]))
  const seen = new Set<string>()
  const reversals = input.lines.map((asked) => {
    const line = byId.get(asked.lineId)
    if (!line || seen.has(asked.lineId)) refuse('bar.refund.bad-line', 'That line is not on this sale.', { status: 422 })
    seen.add(asked.lineId)
    if (asked.quantity === 0 && !asked.goodwillMinor) refuse('bar.refund.nothing', 'Choose a quantity, or an amount of goodwill.', { status: 422 })
    if (asked.quantity > 0 && asked.goodwillMinor) refuse('bar.refund.both', 'A line is refunded by quantity or by a goodwill amount, not both.', { status: 422 })
    const amountMinor = asked.quantity > 0 ? quantityRefundMinor(line!, asked.quantity) : asked.goodwillMinor!
    if (asked.quantity > line!.quantity - line!.reversedQuantity || amountMinor > line!.amountMinor - line!.reversedMinor)
      refuse(TOO_MUCH.code, TOO_MUCH.reason, { status: 409, remedy: TOO_MUCH.remedy })
    return { line: line!, quantity: asked.quantity, amountMinor }
  })
  const total = reversals.reduce((s, r) => s + r.amountMinor, 0)
  if (total !== input.expectedTotalMinor)
    refuse('bar.refund.total-changed', `The refund comes to ${await moneyInWords(total)}, not ${await moneyInWords(input.expectedTotalMinor)}.`, { status: 409, remedy: 'Check the lines and try again.' })

  const asked = await requestRefund(unit, { partId: part!.part_id!, amountMinor: total, requestedBy: by })
  const at = nowMs()
  for (const r of reversals) {
    // The line's triggers refuse a reversal past what was sold, however two refunds race.
    unit.add(sql`INSERT INTO bar_sale_reversals (id, sale_line_id, refund_id, state, quantity, amount_minor, reason_term, stock_outcome, requested_by, created_at, updated_at)
      SELECT ${newId('bsrv')}, ${r.line.id}, ${asked.refundId}, 'requested', ${r.quantity}, ${r.amountMinor}, ${input.reasonTermId}, ${input.stockOutcome}, ${by}, ${at}, ${at}
       WHERE ${assertTerm(input.reasonTermId, REASONS)}`)
      .expect(1, { code: 'bar.refund.bad-reason', reason: 'That reason is not on the list.', remedy: 'Choose a reason from the list.' })
  }
  unit.audit({ action: 'state', record: ['bar.sale', sale!.id], detail: { to: 'refund-requested', refundId: asked.refundId, amountMinor: total } })
  return { ...asked, amountMinor: total }
}

type Where = { productionId: string | null, performanceId: string | null }
type Refund = { id: string, amountMinor: number, by: string | null }

/**
 * The money has gone back: the refund's reversals succeed and the income comes off the accounts it
 * went to. A refund made from Payments' own screens names no lines, so it is spread over them first.
 */
export async function refunded(unit: UnitView, saleId: string, refund: Refund, { where, lines = { sql: 'l.sale_id = ?', params: [saleId] } }: { where: Where, lines?: LinesOf }): Promise<OwnerEntry[]> {
  const usual = await defaultTaxCode()
  const rows = await all<{ account: string | null, code: string, amount: number }>(
    `SELECT c.income_account_id AS account, coalesce(p.tax_code, ?) AS code, sum(r.amount_minor) AS amount FROM bar_sale_reversals r
       JOIN bar_sale_lines l ON l.id = r.sale_line_id JOIN bar_variants v ON v.id = l.variant_id
       JOIN bar_products p ON p.id = v.product_id JOIN bar_categories c ON c.id = p.category_id
      WHERE r.refund_id = ? AND r.state = 'requested' AND l.sale_id = ? GROUP BY c.income_account_id, code ORDER BY c.income_account_id, code`,
    usual, refund.id, saleId,
  )
  if (!rows.length) return await spreadRefund(unit, refund, lines, { usual, where })
  // Goods handed back go back to stock, before the reversals stop being requested.
  await returnForRefund(unit, refund.id)
  const at = nowMs()
  unit.add({ sql: "UPDATE bar_sale_reversals SET state = 'succeeded', updated_at = ? WHERE refund_id = ? AND state = 'requested'", params: [at, refund.id] })
  unit.announce('bar.sale.refunded', { saleId, refundId: refund.id }, { record: ['bar.sale', saleId] })
  return rows.map(r => ({ account: r.account ?? INCOME, amountMinor: r.amount, taxCode: r.code, ...where }))
}

/** The paid lines a refund with no lines named is spread over: a predicate on `l` (a line) and `s` (its sale). */
export interface LinesOf { sql: string, params: unknown[] }

interface Room { id: string, saleId: string, account: string | null, code: string, productionId: string | null, performanceId: string | null, room: number }

/** Shares out `amount` over what is left on each line, in order; what no line can take is returned. */
export function shareOver(amount: number, lines: readonly Room[]): { shares: { line: Room, amountMinor: number }[], over: number } {
  let left = amount
  const shares: { line: Room, amountMinor: number }[] = []
  for (const line of lines) {
    const take = Math.min(left, line.room)
    if (take > 0) shares.push({ line, amountMinor: take })
    left -= take
  }
  return { shares, over: left }
}

/**
 * A refund made from Payments' own screens: goodwill on the lines, in order, up to what is left on
 * each, so the bar's takings, sales list and Reports see it as the ledger does (money pass, R7).
 */
async function spreadRefund(unit: UnitView, refund: Refund, lines: LinesOf, { usual, where }: { usual: string, where: Where }): Promise<OwnerEntry[]> {
  const [rooms, reason] = await Promise.all([
    all<Room>(
      `SELECT l.id, s.id AS saleId, c.income_account_id AS account, coalesce(p.tax_code, ?) AS code, f.production_id AS productionId, o.performance_id AS performanceId,
              l.amount_minor - coalesce((SELECT sum(r.amount_minor) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state <> 'failed'), 0) AS room
         FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id JOIN bar_openings o ON o.id = s.opening_id LEFT JOIN core_performances f ON f.id = o.performance_id
         JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id JOIN bar_categories c ON c.id = p.category_id
        WHERE s.state = 'paid' AND (${lines.sql}) ORDER BY s.created_at, s.id, l.created_at, l.id`,
      usual, ...lines.params,
    ),
    // A reversal needs a reason: Goodwill, or the first on the list if the theatre has renamed it away.
    first<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = ? ORDER BY slug = 'goodwill' DESC, retired_at IS NOT NULL, sort, id LIMIT 1", REASONS),
  ])
  const { shares, over } = reason && refund.by ? shareOver(refund.amountMinor, rooms) : { shares: [], over: refund.amountMinor }
  const entries: OwnerEntry[] = shares.map(({ line, amountMinor }) => ({ account: line.account ?? INCOME, amountMinor, taxCode: line.code, productionId: line.productionId, performanceId: line.performanceId }))
  if (over > 0) entries.push({ account: INCOME, amountMinor: over, taxCode: rooms.length && new Set(rooms.map(r => r.code)).size === 1 ? rooms[0]!.code : usual, ...where })
  if (!shares.length) return entries
  const at = nowMs()
  unit.insertSet(saleReversals, shares.map(({ line, amountMinor }) => ({ id: newId('bsrv'), saleLineId: line.id, refundId: refund.id, state: 'requested', quantity: 0, amountMinor, reasonTerm: reason!.id, stockOutcome: 'none', requestedBy: refund.by, createdAt: at, updatedAt: at })))
  unit.add({ sql: "UPDATE bar_sale_reversals SET state = 'succeeded', updated_at = ? WHERE refund_id = ? AND state = 'requested'", params: [at, refund.id] })
  for (const saleId of new Set(shares.map(s => s.line.saleId)))
    unit.announce('bar.sale.refunded', { saleId, refundId: refund.id }, { record: ['bar.sale', saleId] })
  return entries
}

/** The refund failed or was declined: its reversals let go of what they held. Safe to repeat. */
export function released(unit: UnitView, refundId: string): void {
  unit.add({ sql: "UPDATE bar_sale_reversals SET state = 'failed', updated_at = ? WHERE refund_id = ? AND state = 'requested'", params: [nowMs(), refundId] })
}
