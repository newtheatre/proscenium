// Festival's figures (AT-2, Reports REP-02): stars in plans by performance, and the distinct people
// with a plan, each on the performance's operating day and narrowed by subquery (M8, M9).
import { sql, type SQL } from 'drizzle-orm'
import { useDb, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { keyColumn, measuredPerformances, type PerformanceBreakdown } from '#modules/core'

export const STAR_KEYS: Breakdown[] = ['performance', 'production', 'season', 'collection', 'venue', 'space', 'day']
export const PLANNER_KEYS: Breakdown[] = ['season', 'collection', 'day']
export const ABILITY = 'festival.attendance.view'
const NONE = 'none'

async function counted(query: MeasureQuery, value: SQL): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const keys = query.by as PerformanceBreakdown[]
  const performances = measuredPerformances(query, keys)
  if (!performances) return 'unsupported'
  const group = (i: number) => sql.raw(`g${i}`)
  const columns = [...keys.map((k, i) => sql`${sql.raw(`mp.${keyColumn(k)}`)} AS ${group(i)}`), sql`${value} AS value`]
  const rows = await useDb().all<Record<string, unknown>>(sql`SELECT ${sql.join(columns, sql`, `)}
    FROM (${performances}) mp JOIN festival_plan_entries e ON e.performance_id = mp.performance_id
    ${keys.length ? sql`GROUP BY ${sql.join(keys.map((_, i) => group(i)), sql`, `)}` : sql``}`)
  return { rows: rows.map(r => ({ keys: Object.fromEntries(keys.map((k, i) => [k, r[`g${i}`] === null ? NONE : String(r[`g${i}`])])), value: Number(r.value ?? 0) })) }
}

export const countStars = (query: MeasureQuery) => counted(query, sql`count(*)`)
export const countPlanners = (query: MeasureQuery) => counted(query, sql`count(DISTINCT e.account_id)`)
