// Box office's figures (Reports REP-02): tickets counted from its own tables and money from its own
// accounts in the ledger, each on the performance's operating day (M8) and narrowed by subquery (M9).
import { sql, type SQL } from 'drizzle-orm'
import { useDb, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { isPerformanceBreakdown, keyColumn, measuredPerformances } from '#modules/core'
import { performanceTotals, type PerformanceTotal } from '#modules/finance'

export const PERFORMANCE_KEYS: Breakdown[] = ['performance', 'production', 'season', 'collection', 'venue', 'space', 'day', 'month']
export const TICKET_KEYS: Breakdown[] = [...PERFORMANCE_KEYS, 'box-office.ticket-type', 'box-office.channel']
export const TICKET_FILTERS: Breakdown[] = ['box-office.ticket-type', 'box-office.channel']
export const ABILITY = 'box-office.report.view'

/** A key with no value, such as the season of a production in none. */
export const NONE = 'none'

/** The pass whose entry a line is, by subquery, or null for any other line. */
export const PASS_OF_LINE = sql`(SELECT p.pass_type_id FROM box_office_pass_redemptions d JOIN box_office_passes p ON p.id = d.pass_id WHERE d.id = l.pass_redemption_id)`
// A pass's entries sit on one hidden ticket type, so they are named by their pass instead: `pass:<pass type>`.
const OWN: Record<string, SQL> = {
  'box-office.ticket-type': sql`CASE WHEN l.pass_redemption_id IS NULL THEN l.ticket_type_id ELSE 'pass:' || ${PASS_OF_LINE} END`,
  'box-office.channel': sql`o.channel`,
  'box-office.pass-type': PASS_OF_LINE,
}
const keySql = (key: Breakdown): SQL => isPerformanceBreakdown(key) ? sql.raw(`mp.${keyColumn(key)}`) : OWN[key]!
const performanceKeys = (by: Breakdown[]) => by.filter(isPerformanceBreakdown)
const groupAs = (i: number) => sql.raw(`g${i}`)
const keysOf = (by: Breakdown[], row: Record<string, unknown>) => Object.fromEntries(by.map((k, i) => [k, row[`g${i}`] === null ? NONE : String(row[`g${i}`])]))

/** Only the tables a read needs, so a count of tickets reads tickets alone (P-REP-1). */
export const COMPLIMENTARY = sql`l.ticket_type_id IN (SELECT id FROM box_office_ticket_types WHERE kind = 'complimentary')`
/** A ticket that is a pass's entry. */
export const PASS_ENTRY = sql`l.pass_redemption_id IS NOT NULL`

function joins(query: MeasureQuery, uses: ('line' | 'order')[]): SQL {
  const keys = [...query.by, ...(query.filter ? [query.filter.key] : [])]
  const order = uses.includes('order') || keys.includes('box-office.channel')
  const line = order || uses.includes('line') || keys.includes('box-office.ticket-type') || keys.includes('box-office.pass-type')
  return sql.join([
    line ? sql` JOIN box_office_order_lines l ON l.id = t.order_line_id` : sql``,
    order ? sql` JOIN box_office_orders o ON o.id = l.order_id` : sql``,
  ], sql``)
}

/**
 * Counts valid tickets (or what `count` says of them) on performances in the period and scope,
 * where `where` holds, grouped by the asked keys. `unsupported` for a scope a performance cannot answer.
 */
export async function countTickets(query: MeasureQuery, options: { where?: SQL, count?: SQL, uses?: ('line' | 'order')[] } = {}): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const performances = measuredPerformances(query, performanceKeys(query.by))
  if (!performances) return 'unsupported'
  const filter = query.filter ? sql` AND ${keySql(query.filter.key)} IN (SELECT value FROM json_each(${JSON.stringify(query.filter.values)}))` : sql``
  return grouped(query, options.count ?? sql`count(*)`, sql`FROM (${performances}) mp
    JOIN box_office_tickets t ON t.performance_id = mp.performance_id${joins(query, options.uses ?? [])}
    WHERE t.state = 'valid'${options.where ? sql` AND ${options.where}` : sql``}${filter}`)
}

/**
 * Counts live ticket lines (or what `value` says of them) on orders in `orderState`, on performances
 * in the period and scope: what the order holds, where countTickets reads the tickets issued for it.
 * With `money` each row carries its order's currency, never added across currencies (M7).
 */
export async function countLines(query: MeasureQuery, options: { orderState: 'confirmed' | 'reserved', where?: SQL, value?: SQL, money?: boolean }): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const performances = measuredPerformances(query, performanceKeys(query.by))
  if (!performances) return 'unsupported'
  const filter = query.filter ? sql` AND ${keySql(query.filter.key)} IN (SELECT value FROM json_each(${JSON.stringify(query.filter.values)}))` : sql``
  return grouped(query, options.value ?? sql`count(*)`, sql`FROM (${performances}) mp
    JOIN box_office_order_lines l ON l.performance_id = mp.performance_id
    JOIN box_office_orders o ON o.id = l.order_id
    WHERE l.kind = 'ticket' AND l.state = 'live' AND o.state = ${options.orderState}${options.where ? sql` AND ${options.where}` : sql``}${filter}`, options.money ? sql`o.currency` : undefined)
}

/** One value per group of the asked keys: `value` over the rows `from` reads. */
async function grouped(query: MeasureQuery, value: SQL, from: SQL, currency?: SQL): Promise<{ rows: MeasureRow[] }> {
  const columns = [...query.by.map((k, i) => sql`${keySql(k)} AS ${groupAs(i)}`), ...(currency ? [sql`${currency} AS currency`] : []), sql`${value} AS value`]
  const groups = [...query.by.map((_, i) => groupAs(i)), ...(currency ? [sql.raw('currency')] : [])]
  const rows = await useDb().all<Record<string, unknown>>(sql`
    SELECT ${sql.join(columns, sql`, `)} ${from}
    ${groups.length ? sql`GROUP BY ${sql.join(groups, sql`, `)}` : sql``}`)
  // Grouped by currency alone, nothing found is no row; a count with no keys is a row of nought.
  return { rows: rows.filter(r => !currency || r.currency !== null).map(r => ({ keys: keysOf(query.by, r), value: Number(r.value ?? 0), ...(currency ? { currency: String(r.currency) } : {}) })) }
}

/** Seats on sale at performances in the period and scope: every band's pool, added up. */
export async function countCapacity(query: MeasureQuery): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const performances = measuredPerformances(query, performanceKeys(query.by))
  if (!performances) return 'unsupported'
  return grouped(query, sql`coalesce(sum(b.capacity), 0)`, sql`FROM box_office_pools b JOIN (${performances}) mp ON mp.performance_id = b.performance_id`)
}

/**
 * Money on Box office's own accounts by performance, worked out by `pick` from each performance's
 * totals by kind of posting, then added up by the asked keys and currency. Never across currencies (M7).
 */
export async function sumMoney(query: MeasureQuery, pick: (totals: PerformanceTotal[]) => number): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const keys = performanceKeys(query.by)
  const performances = measuredPerformances(query, keys)
  if (!performances) return 'unsupported'
  const totals = await performanceTotals('box-office', sql`SELECT performance_id FROM (${performances})`)
  // A performance has several key sets when asked by collection: its money counts in each.
  const keyed = new Map<string, Record<string, string>[]>()
  if (keys.length) {
    for (const row of await useDb().all<Record<string, unknown>>(performances)) {
      const id = String(row.performance_id)
      keyed.set(id, [...keyed.get(id) ?? [], Object.fromEntries(keys.map(k => [k, row[keyColumn(k)] === null ? NONE : String(row[keyColumn(k)])]))])
    }
  }
  const byPerformance = new Map<string, PerformanceTotal[]>()
  for (const t of totals) byPerformance.set(`${t.performanceId}\u0000${t.currency}`, [...byPerformance.get(`${t.performanceId}\u0000${t.currency}`) ?? [], t])
  const out = new Map<string, MeasureRow>()
  for (const group of byPerformance.values()) {
    const { performanceId, currency } = group[0]!
    for (const rowKeys of keys.length ? keyed.get(performanceId) ?? [] : [{}]) {
      const id = JSON.stringify([rowKeys, currency])
      const row = out.get(id) ?? { keys: rowKeys, value: 0, currency }
      row.value += pick(group)
      out.set(id, row)
    }
  }
  return { rows: [...out.values()] }
}

// Box office's accounts hold money net of VAT; the VAT split out at posting is added back for a price paid.
const credits = (totals: PerformanceTotal[], kind?: string) => totals.filter(t => !kind || t.kind === kind).reduce((sum, t) => sum + t.creditsMinor + t.taxMinor, 0)

/** What was paid for tickets and everything sold with them. */
export const gross = (totals: PerformanceTotal[]) => credits(totals, 'sale')
/** What was given back, as a positive amount. */
export const refunds = (totals: PerformanceTotal[]) => -credits(totals, 'refund')
/** What was kept: every kind of posting, so a move between Box office's own accounts nets to nothing. */
export const net = (totals: PerformanceTotal[]) => credits(totals)
/** What was kept, less the VAT within it. */
export const netOfVat = (totals: PerformanceTotal[]) => totals.reduce((sum, t) => sum + t.creditsMinor, 0)

/**
 * People counted in with the door counter (BO-73), less presses undone, on performances in the
 * period and scope; `timedOnly` keeps timed performances, whose counted people are walk-ups.
 */
export async function countHeadcount(query: MeasureQuery, options: { timedOnly?: boolean } = {}): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  if (query.filter) return 'unsupported'
  const performances = measuredPerformances(query, performanceKeys(query.by))
  if (!performances) return 'unsupported'
  const timed = options.timedOnly ? sql` AND mp.performance_id IN (SELECT id FROM core_performances WHERE shape = 'timed')` : sql``
  return grouped(query, sql`coalesce(sum(h.quantity), 0)`, sql`FROM (${performances}) mp
    JOIN box_office_headcount_taps h ON h.performance_id = mp.performance_id
    WHERE h.kind = 'in' AND NOT EXISTS (SELECT 1 FROM box_office_headcount_taps u WHERE u.reverses_id = h.id)${timed}`)
}
