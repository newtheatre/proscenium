// What the bar sold at a performance or at one opening (BAR-41, BAR-45): paid sales less refunds that
// went through, as Reports counts them, for the Bar record tab, an opening's page, Front of house's
// figure and the night report.
import { sql } from 'drizzle-orm'
import { all, first } from '#kit'
import { methodTakings, type MethodTaking } from '#modules/payments'

const NET = "l.amount_minor - coalesce((SELECT sum(r.amount_minor) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state = 'succeeded'), 0)"
const NET_ITEMS = "l.quantity - coalesce((SELECT sum(r.quantity) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state = 'succeeded'), 0)"
const LABEL = "CASE WHEN v.name = 'Each' THEN p.name ELSE p.name || ', ' || v.name END"
const TOP = 5 // not-policy: how many top sellers a summary lists

/** Openings for one performance, or one opening. */
export type Scope = { performance: string } | { opening: string }
const where = (scope: Scope) => 'performance' in scope ? { clause: 'o.performance_id = ?', id: scope.performance } : { clause: 'o.id = ?', id: scope.opening }

export interface OutletTakings { outletId: string, outlet: string, amountMinor: number, currency: string, sales: number }
export interface TopSeller { variantId: string, label: string, quantity: number, amountMinor: number, currency: string }
export interface CategoryTakings { categoryId: string, category: string, quantity: number, amountMinor: number, currency: string }
export interface PerformanceOpening { id: string, outlet: string, state: 'open' | 'closed', openedAt: number, closedAt: number | null }
export interface Totals { amountMinor: number, sales: number, refundedMinor: number, discountMinor: number }
export interface StockUsed { stockItemId: string, name: string, baseUnit: 'each' | 'ml' | 'g', countUnitSize: number, packSize: number, packName: string, quantity: number }

/** Takings at each outlet, by name. */
export async function takingsByOutlet(scope: Scope): Promise<OutletTakings[]> {
  const w = where(scope)
  const rows = await all<{ outletId: string, outlet: string, amount: number, currency: string, sales: number }>(
    `SELECT o.outlet_id AS outletId, t.name AS outlet, sum(${NET}) AS amount, s.currency, count(DISTINCT s.id) AS sales
       FROM bar_openings o JOIN bar_outlets t ON t.id = o.outlet_id JOIN bar_sales s ON s.opening_id = o.id AND s.state = 'paid' JOIN bar_sale_lines l ON l.sale_id = s.id
      WHERE ${w.clause} GROUP BY o.outlet_id, s.currency ORDER BY lower(t.name), o.outlet_id`, w.id)
  return rows.map(r => ({ outletId: r.outletId, outlet: r.outlet, amountMinor: Number(r.amount), currency: r.currency, sales: Number(r.sales) }))
}

/** Takings by category, the most first. */
export async function takingsByCategory(scope: Scope): Promise<CategoryTakings[]> {
  const w = where(scope)
  const rows = await all<{ categoryId: string, category: string, quantity: number, amount: number, currency: string }>(
    `SELECT c.id AS categoryId, c.name AS category, sum(${NET_ITEMS}) AS quantity, sum(${NET}) AS amount, s.currency
       FROM bar_openings o JOIN bar_sales s ON s.opening_id = o.id AND s.state = 'paid' JOIN bar_sale_lines l ON l.sale_id = s.id
       JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id JOIN bar_categories c ON c.id = p.category_id
      WHERE ${w.clause} GROUP BY c.id, s.currency ORDER BY amount DESC, lower(c.name)`, w.id)
  return rows.map(r => ({ categoryId: r.categoryId, category: r.category, quantity: Number(r.quantity), amountMinor: Number(r.amount), currency: r.currency }))
}

/** What sold most, by the number sold, then by takings. */
export async function topSellers(scope: Scope): Promise<TopSeller[]> {
  const w = where(scope)
  const rows = await all<{ variantId: string, label: string, quantity: number, amount: number, currency: string }>(
    `SELECT l.variant_id AS variantId, ${LABEL} AS label, sum(${NET_ITEMS}) AS quantity, sum(${NET}) AS amount, s.currency
       FROM bar_openings o JOIN bar_sales s ON s.opening_id = o.id AND s.state = 'paid' JOIN bar_sale_lines l ON l.sale_id = s.id
       JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id
      WHERE ${w.clause} GROUP BY l.variant_id, s.currency HAVING sum(${NET_ITEMS}) > 0
      ORDER BY quantity DESC, amount DESC, label LIMIT ?`, w.id, TOP)
  return rows.map(r => ({ variantId: r.variantId, label: r.label, quantity: Number(r.quantity), amountMinor: Number(r.amount), currency: r.currency }))
}

/** Takings less refunds, the paid sales, what refunds gave back and the discounts given. */
export async function totals(scope: Scope): Promise<Totals> {
  const w = where(scope)
  const row = await first<{ amount: number | null, sales: number, refunded: number | null, discount: number | null }>(
    `SELECT sum(${NET}) AS amount, count(DISTINCT s.id) AS sales, sum(l.amount_minor) - sum(${NET}) AS refunded, sum(l.discount_minor) AS discount
       FROM bar_openings o JOIN bar_sales s ON s.opening_id = o.id AND s.state = 'paid' JOIN bar_sale_lines l ON l.sale_id = s.id WHERE ${w.clause}`, w.id)
  return { amountMinor: Number(row?.amount ?? 0), sales: Number(row?.sales ?? 0), refundedMinor: Number(row?.refunded ?? 0), discountMinor: Number(row?.discount ?? 0) }
}

/** The payment-method accounts the money came through, less refunds that went back through each. */
export function takingsByMethod(scope: Scope): Promise<MethodTaking[]> {
  const sales = 'performance' in scope
    ? sql`SELECT s.id FROM bar_sales s JOIN bar_openings o ON o.id = s.opening_id WHERE o.performance_id = ${scope.performance}`
    : sql`SELECT s.id FROM bar_sales s WHERE s.opening_id = ${scope.opening}`
  return methodTakings('bar', sales)
}

/** Stock its sales took, less what refunds and sales taken off a tab put back, by item. */
export async function stockUsed(scope: Scope): Promise<StockUsed[]> {
  const w = where(scope)
  const rows = await all<StockUsed>(
    `SELECT i.id AS stockItemId, i.name, i.base_unit AS baseUnit, i.count_unit_size AS countUnitSize, i.pack_size AS packSize, i.pack_name AS packName, -sum(m.quantity) AS quantity
       FROM bar_stock_movements m JOIN bar_stock_items i ON i.id = m.stock_item_id
      WHERE (m.kind IN ('sale', 'sale_reversal') AND m.source_type = 'bar.sale-line' AND m.source_id IN (
               SELECT l.id FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id JOIN bar_openings o ON o.id = s.opening_id WHERE ${w.clause}))
         OR (m.kind = 'sale_reversal' AND m.source_type = 'bar.sale-reversal' AND m.source_id IN (
               SELECT r.id FROM bar_sale_reversals r JOIN bar_sale_lines l ON l.id = r.sale_line_id JOIN bar_sales s ON s.id = l.sale_id JOIN bar_openings o ON o.id = s.opening_id WHERE ${w.clause}))
      GROUP BY i.id HAVING sum(m.quantity) <> 0 ORDER BY lower(i.name)`, w.id, w.id)
  return rows.map(r => ({ ...r, quantity: Number(r.quantity) }))
}

/** The performance's openings, oldest first. */
export async function openingsOf(performanceId: string): Promise<PerformanceOpening[]> {
  return await all<PerformanceOpening>(
    `SELECT o.id, t.name AS outlet, o.state, o.opened_at AS openedAt, o.closed_at AS closedAt
       FROM bar_openings o JOIN bar_outlets t ON t.id = o.outlet_id WHERE o.performance_id = ? ORDER BY o.opened_at, o.id`, performanceId)
}

/** Floating tabs written off (BAR-26), with what they owed, by currency. A staff tab belongs to no opening. */
export async function writtenOffTabs(scope: Scope): Promise<{ currency: string, tabs: number, amountMinor: number }[]> {
  const w = where(scope)
  return await all(
    `SELECT t.currency, count(*) AS tabs, sum(t.total_minor) AS amountMinor FROM bar_tabs t JOIN bar_openings o ON o.id = t.opening_id
      WHERE ${w.clause} AND t.kind = 'floating' AND t.state = 'written_off' GROUP BY t.currency ORDER BY t.currency`, w.id)
}

/** How many sales were refused. */
export async function refusals(scope: Scope): Promise<number> {
  const w = where(scope)
  const row = await first<{ n: number }>(
    `SELECT count(*) AS n FROM bar_age_checks a JOIN bar_openings o ON o.id = a.opening_id WHERE ${w.clause} AND a.outcome = 'refused'`, w.id)
  return Number(row?.n ?? 0)
}
