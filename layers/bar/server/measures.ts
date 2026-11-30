// Bar's figures (Reports REP-21): takings and items sold from paid sales, less what was refunded, each
// on its opening's operating day. An opening at no performance answers `none` for the show's keys.
import { sql, type SQL } from 'drizzle-orm'
import { useDb, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { measuredPerformances } from '#modules/core'

export const FILTERS: Breakdown[] = ['bar.outlet', 'bar.category', 'bar.price-list']
export const KEYS: Breakdown[] = ['performance', 'production', 'season', 'day', 'month', ...FILTERS]

const NONE = 'none'
const KEY: Record<string, SQL> = {
  'performance': sql`o.performance_id`,
  'production': sql`p.production_id`,
  'season': sql`pr.season_id`,
  'day': sql`o.operating_day`,
  'month': sql`substr(o.operating_day, 1, 7)`, // not-policy: YYYY-MM of a YYYY-MM-DD date
  'bar.outlet': sql`o.outlet_id`,
  'bar.category': sql`bp.category_id`,
  'bar.price-list': sql`s.price_list_id`,
}
const REVERSED = (column: 'amount_minor' | 'quantity') => sql.raw(`coalesce((SELECT sum(r.${column}) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state = 'succeeded'), 0)`)

/** What paid sales brought in (money) or how many items they sold, by the asked keys; `unsupported` for a scope no opening can answer. */
export async function sumSales(query: MeasureQuery, what: 'takings' | 'items'): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const scoped = query.scope ? measuredPerformances(query) : null
  if (query.scope && !scoped) return 'unsupported'
  const keys = [...query.by, ...(query.filter ? [query.filter.key] : [])]
  const shows = keys.some(k => k === 'production' || k === 'season')
  const value = what === 'takings' ? sql`sum(l.amount_minor - ${REVERSED('amount_minor')})` : sql`sum(l.quantity - ${REVERSED('quantity')})`
  const groups = [...query.by.map((k, i) => sql`${KEY[k]!} AS ${sql.raw(`g${i}`)}`), ...(what === 'takings' ? [sql`s.currency AS currency`] : [])]
  const groupBy = [...query.by.map((_, i) => sql.raw(`g${i}`)), ...(what === 'takings' ? [sql.raw('currency')] : [])]
  const rows = await useDb().all<Record<string, unknown>>(sql`
    SELECT ${sql.join([...groups, sql`${value} AS value`], sql`, `)}
    FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id JOIN bar_openings o ON o.id = s.opening_id
      ${shows ? sql`LEFT JOIN core_performances p ON p.id = o.performance_id LEFT JOIN core_productions pr ON pr.id = p.production_id` : sql``}
      ${keys.includes('bar.category') ? sql`JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products bp ON bp.id = v.product_id` : sql``}
    WHERE s.state = 'paid' AND o.operating_day BETWEEN ${query.from} AND ${query.to}
      ${scoped ? sql`AND o.performance_id IN (SELECT performance_id FROM (${scoped}))` : sql``}
      ${query.filter ? sql`AND ${KEY[query.filter.key]!} IN (SELECT value FROM json_each(${JSON.stringify(query.filter.values)}))` : sql``}
    ${groupBy.length ? sql`GROUP BY ${sql.join(groupBy, sql`, `)}` : sql``}`)
  return {
    rows: rows.filter(r => r.value !== null).map(r => ({
      keys: Object.fromEntries(query.by.map((k, i) => [k, r[`g${i}`] === null ? NONE : String(r[`g${i}`])])),
      value: Number(r.value),
      ...(what === 'takings' ? { currency: String(r.currency) } : {}),
    })),
  }
}
