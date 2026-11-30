// Core's own figures (Reports REP-24): performances that go ahead, the seats they offer and the
// minutes they take, read straight from the programme; a draft or cancelled performance counts nowhere.
import { sql, type SQL } from 'drizzle-orm'
import { useDb, type MeasureQuery, type MeasureRow } from '#kit'
import { keyColumn, measuredPerformances, PERFORMANCE_BREAKDOWNS, type PerformanceBreakdown } from './performances'

export const PROGRAMME_KEYS = [...PERFORMANCE_BREAKDOWNS]
const VALUE = {
  count: sql`count(*)`,
  seats: sql`sum(coalesce(f.capacity, pr.capacity, s.default_capacity))`,
  minutes: sql`sum((f.ends_at - f.starts_at) / 60000)`, // not-policy: milliseconds in a minute
} satisfies Record<string, SQL>

export async function programmeFigure(query: MeasureQuery, what: keyof typeof VALUE): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const keys = [...new Set([...query.by, ...(query.filter ? [query.filter.key] : [])])] as PerformanceBreakdown[]
  const scoped = measuredPerformances(query, keys)
  if (!scoped) return 'unsupported'
  const filter = query.filter ? sql`AND m.${sql.raw(keyColumn(query.filter.key as PerformanceBreakdown))} IN (SELECT value FROM json_each(${JSON.stringify(query.filter.values)}))` : sql``
  const groups = query.by.map((k, i) => sql`m.${sql.raw(keyColumn(k as PerformanceBreakdown))} AS ${sql.raw(`g${i}`)}`)
  const rows = await useDb().all<Record<string, unknown>>(sql`
    SELECT ${sql.join([...groups, sql`${VALUE[what]} AS value`], sql`, `)}
    FROM (${scoped}) m JOIN core_performances f ON f.id = m.performance_id JOIN core_productions pr ON pr.id = f.production_id JOIN core_spaces s ON s.id = f.space_id
    WHERE f.state IN ('scheduled', 'completed') ${filter}
    ${query.by.length ? sql`GROUP BY ${sql.join(query.by.map((_, i) => sql.raw(`g${i}`)), sql`, `)}` : sql``}`)
  return {
    rows: rows.filter(r => r.value !== null).map(r => ({
      keys: Object.fromEntries(query.by.map((k, i) => [k, r[`g${i}`] === null ? 'none' : String(r[`g${i}`])])),
      value: Number(r.value),
    })),
  }
}
