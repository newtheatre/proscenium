// What the bar sold at a performance (BAR-45): its openings' paid sales less refunds that went through,
// as Reports counts them, for the Bar record tab, Front of house's figure and the night report.
import { all, first } from '#kit'

const NET = "l.amount_minor - coalesce((SELECT sum(r.amount_minor) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state = 'succeeded'), 0)"
const NET_ITEMS = "l.quantity - coalesce((SELECT sum(r.quantity) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state = 'succeeded'), 0)"
const LABEL = "CASE WHEN v.name = 'Each' THEN p.name ELSE p.name || ', ' || v.name END"
const TOP = 5 // not-policy: how many top sellers a performance's tab lists

export interface OutletTakings { outletId: string, outlet: string, amountMinor: number, currency: string, sales: number }
export interface TopSeller { variantId: string, label: string, quantity: number, amountMinor: number, currency: string }
export interface PerformanceOpening { id: string, outlet: string, state: 'open' | 'closed', openedAt: number, closedAt: number | null }

/** Takings at each outlet that traded for the performance, by name. */
export async function takingsByOutlet(performanceId: string): Promise<OutletTakings[]> {
  const rows = await all<{ outletId: string, outlet: string, amount: number, currency: string, sales: number }>(
    `SELECT o.outlet_id AS outletId, t.name AS outlet, sum(${NET}) AS amount, s.currency, count(DISTINCT s.id) AS sales
       FROM bar_openings o JOIN bar_outlets t ON t.id = o.outlet_id JOIN bar_sales s ON s.opening_id = o.id AND s.state = 'paid' JOIN bar_sale_lines l ON l.sale_id = s.id
      WHERE o.performance_id = ? GROUP BY o.outlet_id, s.currency ORDER BY lower(t.name), o.outlet_id`, performanceId)
  return rows.map(r => ({ outletId: r.outletId, outlet: r.outlet, amountMinor: Number(r.amount), currency: r.currency, sales: Number(r.sales) }))
}

/** What sold most at the performance, by the number sold, then by takings. */
export async function topSellers(performanceId: string): Promise<TopSeller[]> {
  const rows = await all<{ variantId: string, label: string, quantity: number, amount: number, currency: string }>(
    `SELECT l.variant_id AS variantId, ${LABEL} AS label, sum(${NET_ITEMS}) AS quantity, sum(${NET}) AS amount, s.currency
       FROM bar_openings o JOIN bar_sales s ON s.opening_id = o.id AND s.state = 'paid' JOIN bar_sale_lines l ON l.sale_id = s.id
       JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id
      WHERE o.performance_id = ? GROUP BY l.variant_id, s.currency HAVING sum(${NET_ITEMS}) > 0
      ORDER BY quantity DESC, amount DESC, label LIMIT ?`, performanceId, TOP)
  return rows.map(r => ({ variantId: r.variantId, label: r.label, quantity: Number(r.quantity), amountMinor: Number(r.amount), currency: r.currency }))
}

/** The performance's openings, oldest first. */
export async function openingsOf(performanceId: string): Promise<PerformanceOpening[]> {
  return await all<PerformanceOpening>(
    `SELECT o.id, t.name AS outlet, o.state, o.opened_at AS openedAt, o.closed_at AS closedAt
       FROM bar_openings o JOIN bar_outlets t ON t.id = o.outlet_id WHERE o.performance_id = ? ORDER BY o.opened_at, o.id`, performanceId)
}

/** How many sales were refused at the performance's openings. */
export async function refusalsAt(performanceId: string): Promise<number> {
  const row = await first<{ n: number }>(
    "SELECT count(*) AS n FROM bar_age_checks a JOIN bar_openings o ON o.id = a.opening_id WHERE o.performance_id = ? AND a.outcome = 'refused'", performanceId)
  return Number(row?.n ?? 0)
}
