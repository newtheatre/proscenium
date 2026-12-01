// The bar's CSV files (BAR-40, BAR-44), built in the request as other modules' exports are (part 12).
// Times are the theatre's wall clock and money is in units, so a spreadsheet reads both as they are.
import type { z } from 'zod'
import { all, theatreTimeZone } from '#kit'
import { localParts } from '#kit/clock'
import { toCsv } from '#modules/core'
import { PRODUCT_NAME, register, RESTRICTED } from './age-checks'
import { listSales, type salesFilters } from './refunds'

/** The most rows one file takes, as the members export. */
export const EXPORT_LIMIT = 10_000 // not-policy: rows one Worker response builds comfortably

const pad = (n: number) => String(n).padStart(2, '0')
function wallClock(zone: string): (ms: number | null) => string {
  return (ms) => {
    if (ms === null) return ''
    const p = localParts(ms, zone)
    return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`
  }
}
const units = (minor: number) => (minor / 100).toFixed(2) // not-policy: minor units to units; every currency sold here has two decimals
// As Bar sales says them.
const STATES: Record<string, string> = { open: 'Not paid', awaiting_payment: 'Waiting for payment', on_tab: 'On a tab', paid: 'Paid', void: 'Void' }

/** The bar sales list with the filters on screen, newest first, up to EXPORT_LIMIT rows. */
export async function salesCsv(filters: z.infer<typeof salesFilters>): Promise<{ csv: string, rows: number }> {
  const at = wallClock(await theatreTimeZone())
  const rows = await listSales(filters, EXPORT_LIMIT)
  const csv = toCsv(rows.map(r => ({ ...r, at: at(r.at), total: units(r.totalMinor), refunded: units(r.refundedMinor), state: STATES[r.state] ?? r.state })), [
    { key: 'reference', label: 'Reference' },
    { key: 'at', label: 'Time' },
    { key: 'outlet', label: 'Outlet' },
    { key: 'items', label: 'Items' },
    { key: 'total', label: 'Total' },
    { key: 'refunded', label: 'Refunded' },
    { key: 'state', label: 'State' },
  ])
  return { csv, rows: rows.length }
}

interface Range { from: string, to: string }

async function openingsIn(range: Range) {
  return await all<{ day: string, outlet: string, openedAt: number, closedAt: number | null, show: string | null }>(
    `SELECT o.operating_day AS day, t.name AS outlet, o.opened_at AS openedAt, o.closed_at AS closedAt, pr.title AS show
       FROM bar_openings o JOIN bar_outlets t ON t.id = o.outlet_id
       LEFT JOIN core_performances pf ON pf.id = o.performance_id LEFT JOIN core_productions pr ON pr.id = pf.production_id
      WHERE o.operating_day BETWEEN ?1 AND ?2 ORDER BY o.opened_at, o.id LIMIT ?3`, range.from, range.to, EXPORT_LIMIT)
}

async function signaturesOver(range: Range) {
  return await all<{ fromDay: string, toDay: string, outlet: string | null, refusals: number, at: number }>(
    `SELECT r.from_day AS fromDay, r.to_day AS toDay, t.name AS outlet, r.refusals, r.reviewed_at AS at
       FROM bar_register_reviews r LEFT JOIN bar_outlets t ON t.id = r.outlet_id
      WHERE r.from_day <= ?2 AND r.to_day >= ?1 ORDER BY r.reviewed_at, r.id LIMIT ?3`, range.from, range.to, EXPORT_LIMIT)
}

// Lines of sales that were completed (paid, or charged to a tab), whatever was refunded after.
async function restrictedSales(range: Range) {
  return await all<{ day: string, product: string, quantity: number }>(
    `SELECT o.operating_day AS day, ${PRODUCT_NAME} AS product, sum(l.quantity) AS quantity
       FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id JOIN bar_openings o ON o.id = s.opening_id
       JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id JOIN bar_categories c ON c.id = p.category_id
      WHERE o.operating_day BETWEEN ?1 AND ?2 AND coalesce(${RESTRICTED}, 0) = 1
        AND (s.state = 'paid' OR (s.state = 'awaiting_payment' AND s.tab_id IS NOT NULL))
      GROUP BY o.operating_day, p.id, v.id ORDER BY o.operating_day, lower(product) LIMIT ?3`, range.from, range.to, EXPORT_LIMIT)
}

// The licensing export for a range of days (S14): openings, refusals, register checks and restricted
// sales, as four titled tables. It names no one (T-I29): a check is shown by when it was signed.
export async function licensingCsv(range: Range): Promise<{ csv: string, rows: number }> {
  const at = wallClock(await theatreTimeZone())
  const [openings, refusals, signatures, sold] = await Promise.all([
    openingsIn(range), register({ from: range.from, to: range.to, outcome: 'refused' }, EXPORT_LIMIT), signaturesOver(range), restrictedSales(range),
  ])
  const tables = [
    ['Openings', toCsv(openings.map(o => ({ ...o, openedAt: at(o.openedAt), closedAt: at(o.closedAt) })), [
      { key: 'day', label: 'Day' }, { key: 'outlet', label: 'Outlet' }, { key: 'show', label: 'Performance' }, { key: 'openedAt', label: 'Opened' }, { key: 'closedAt', label: 'Closed' },
    ])],
    ['Refusals', toCsv([...refusals].reverse().map(r => ({ ...r, at: at(r.at), product: r.product ?? (r.scope === 'all' ? 'The whole sale' : '') })), [
      { key: 'at', label: 'Time' }, { key: 'outlet', label: 'Outlet' }, { key: 'product', label: 'Product refused' },
      { key: 'reason', label: 'Reason' }, { key: 'description', label: 'Description' },
    ])],
    ['Register checks', toCsv(signatures.map(s => ({ ...s, outlet: s.outlet ?? 'Every outlet', at: at(s.at) })), [
      { key: 'fromDay', label: 'From' }, { key: 'toDay', label: 'To' }, { key: 'outlet', label: 'Outlet' }, { key: 'refusals', label: 'Refusals' }, { key: 'at', label: 'Signed' },
    ])],
    ['Restricted products sold', toCsv(sold, [{ key: 'day', label: 'Day' }, { key: 'product', label: 'Product' }, { key: 'quantity', label: 'Quantity' }])],
  ] as const
  return {
    csv: tables.map(([title, body]) => `${title}\r\n${body}`).join('\r\n'),
    rows: openings.length + refusals.length + signatures.length + sold.length,
  }
}
