// PD-34: Productions' figures for Reports (part 4, core.measure). Each reads performances in the period
// and scope from core's measuredPerformances and joins its own rows to them, as aggregates only.
import { sql, type SQL } from 'drizzle-orm'
import { nowMs, today, useDb, useSetting, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { isPerformanceBreakdown, keyColumn, measuredPerformances } from '#modules/core'

export const PERFORMANCE_KEYS: Breakdown[] = ['performance', 'production', 'season', 'collection', 'venue', 'space', 'day', 'month']
export const ABILITY = 'productions.report.view'
const NONE = 'none'
type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>

const groupAs = (i: number) => sql.raw(`g${i}`)
const keysOf = (by: Breakdown[], row: Record<string, unknown>) => Object.fromEntries(by.map((k, i) => [k, row[`g${i}`] === null ? NONE : String(row[`g${i}`])]))

async function grouped(by: Breakdown[], keySql: (key: Breakdown) => SQL, value: SQL, from: SQL): Promise<{ rows: MeasureRow[] }> {
  const columns = [...by.map((k, i) => sql`${keySql(k)} AS ${groupAs(i)}`), sql`${value} AS value`]
  const rows = await useDb().all<Record<string, unknown>>(sql`SELECT ${sql.join(columns, sql`, `)} ${from}
    ${by.length ? sql`GROUP BY ${sql.join(by.map((_, i) => groupAs(i)), sql`, `)}` : sql``}`)
  return { rows: rows.map(r => ({ keys: keysOf(by, r), value: Number(r.value ?? 0) })) }
}

const performanceKey = (key: Breakdown) => sql.raw(`mp.${keyColumn(key as never)}`)

/** Performances in the period whose show report is (or is not yet) in, by the performance's own keys. */
export async function countReports(query: MeasureQuery, which: 'submitted' | 'late'): Answer {
  const performances = measuredPerformances(query, query.by.filter(isPerformanceBreakdown))
  if (!performances) return 'unsupported'
  const dueAfter = (await useSetting('productions.reports.due-after') as number) * 1000 // not-policy: seconds to milliseconds
  const where = which === 'submitted'
    ? sql`r.state = 'submitted'`
    : sql`f.state IN ('scheduled', 'completed') AND coalesce(r.state, 'none') <> 'submitted' AND f.ends_at + ${dueAfter} < ${nowMs()}`
  return grouped(query.by, performanceKey, sql`count(*)`, sql`FROM (${performances}) mp JOIN core_performances f ON f.id = mp.performance_id
    LEFT JOIN productions_show_reports r ON r.performance_id = f.id WHERE ${where}`)
}

/** The productions with a performance in the period and scope, once each. */
function measuredProductions(query: MeasureQuery): SQL | null {
  const performances = measuredPerformances(query, ['production'])
  return performances && sql`SELECT DISTINCT ${performanceKey('production')} AS production_id FROM (${performances}) mp`
}

/** Open tasks past their due date now, on those productions (a level: never added across time). */
export async function countOverdueTasks(query: MeasureQuery): Answer {
  const productions = measuredProductions(query)
  if (!productions) return 'unsupported'
  return grouped(query.by, () => sql`t.production_id`, sql`count(*)`, sql`FROM productions_tasks t
    WHERE t.production_id IN (${productions}) AND t.state = 'open' AND t.due_on < ${await today()}`)
}

/** Licences standing on those productions, by their state. */
export async function countLicences(query: MeasureQuery): Answer {
  const productions = measuredProductions(query)
  if (!productions) return 'unsupported'
  const key = (k: Breakdown) => k === 'production' ? sql`l.production_id` : sql`l.state`
  const filter = query.filter ? sql` AND l.state IN (SELECT value FROM json_each(${JSON.stringify(query.filter.values)}))` : sql``
  return grouped(query.by, key, sql`count(*)`, sql`FROM productions_licences l WHERE l.production_id IN (${productions})${filter}`)
}

/** Royalties not withdrawn on those productions, estimated or returned, by currency. */
export async function sumRoyalties(query: MeasureQuery): Answer {
  const productions = measuredProductions(query)
  if (!productions) return 'unsupported'
  const by: Breakdown[] = [...query.by, 'productions.currency' as Breakdown]
  const key = (k: Breakdown) => k === 'production' ? sql`l.production_id` : sql`l.currency`
  const { rows } = await grouped(by, key, sql`sum(f.amount_minor)`, sql`FROM productions_licence_fees f JOIN productions_licences l ON l.id = f.licence_id
    WHERE l.production_id IN (${productions}) AND f.kind = 'royalty' AND f.withdrawn_at IS NULL`)
  return { rows: rows.map(({ keys: { 'productions.currency': currency, ...keys }, value }) => ({ keys, value, currency })) }
}
