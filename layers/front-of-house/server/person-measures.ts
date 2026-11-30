// FH-54 (R3-27): each person's minutes and shifts worked, for Reports only. Worked assignments count,
// and confirmed or checked-in ones on a shift that has ended; a scope or a breakdown reads performance shifts.
import { sql, type SQL } from 'drizzle-orm'
import { nowMs, useDb, type PersonMeasureQuery, type PersonRow } from '#kit'
import { dayBounds, isPerformanceBreakdown, keyColumn, measuredPerformances } from '#modules/core'

const MINUTE = 60_000 // not-policy: milliseconds in a minute
const SHIFT_MINUTES = sql`(s.ends_at - s.call_at) / ${MINUTE}`
/** An assignment's minutes, over `a` and its shift `s`; only for the assignments WORKED picks. */
export const ASSIGNMENT_MINUTES = sql`CASE WHEN a.state = 'worked' THEN coalesce(a.minutes_worked, ${SHIFT_MINUTES}) ELSE ${SHIFT_MINUTES} END`
/** Worked, or confirmed and the shift has ended. */
export const WORKED = (now: number) => sql`(a.state = 'worked' OR (a.state IN ('confirmed', 'checked_in') AND s.ends_at <= ${now}))`

const FIGURE: Record<'minutes' | 'shifts', SQL> = {
  minutes: sql`sum(${ASSIGNMENT_MINUTES})`,
  shifts: sql`count(*)`,
}

/** Where the shifts come from: a day range alone, or core's performances in the scope with the asked key. */
async function shiftsIn(query: PersonMeasureQuery): Promise<{ join: SQL, where: SQL, key: SQL | null } | null> {
  if (!query.scope && !query.by) {
    const [from, to] = [await dayBounds(query.from), await dayBounds(query.to)]
    return { join: sql``, where: sql`s.call_at >= ${from.start} AND s.call_at < ${to.end}`, key: null }
  }
  if (query.by && !isPerformanceBreakdown(query.by)) return null
  const performances = measuredPerformances(query, query.by ? [query.by] : [])
  if (!performances) return null
  return { join: sql` JOIN (${performances}) m ON m.performance_id = s.performance_id`, where: sql`1 = 1`, key: query.by ? sql.raw(`m.${keyColumn(query.by)}`) : null }
}

export async function readWorked(query: PersonMeasureQuery, figure: 'minutes' | 'shifts'): Promise<{ rows: PersonRow[] } | 'unsupported'> {
  const shifts = await shiftsIn(query)
  if (!shifts) return 'unsupported'
  const key = shifts.key ? sql`, ${shifts.key} AS k` : sql``
  const rows = await useDb().all<{ person: string, k?: string, value: number }>(sql`SELECT a.account_id AS person${key}, ${FIGURE[figure]} AS value
    FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id${shifts.join}
    WHERE ${shifts.where} AND s.state <> 'cancelled'
      AND ${WORKED(nowMs())}
    GROUP BY a.account_id${shifts.key ? sql`, ${shifts.key}` : sql``}`)
  return { rows: rows.map(r => ({ person: r.person, value: Math.round(r.value), ...(query.by && r.k != null ? { keys: { [query.by]: r.k } } : {}) })) }
}
