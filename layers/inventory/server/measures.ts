// Inventory's five figures for Reports (INV-43, part 4): aggregates only, keyed by department,
// category, kind, venue, production or month. Levels answer for today, whatever the period.
import { sql, type SQL } from 'drizzle-orm'
import { nowMs, useDb, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { operatingDayOf } from '#modules/core'

/** A key with no value, such as the venue of a store in none. */
const NONE = 'none'

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>

/** One value per group of the asked keys, each key read from its column in `keys`. */
async function grouped(query: MeasureQuery, keys: Partial<Record<Breakdown, SQL>>, value: SQL, from: SQL): Answer {
  const as = (i: number) => sql.raw(`g${i}`)
  const columns = [...query.by.map((k, i) => sql`${keys[k]!} AS ${as(i)}`), sql`${value} AS value`]
  const rows = await useDb().all<Record<string, unknown>>(sql`SELECT ${sql.join(columns, sql`, `)} ${from}
    ${query.by.length ? sql`GROUP BY ${sql.join(query.by.map((_, i) => as(i)), sql`, `)}` : sql``}`)
  return { rows: rows.map(r => ({ keys: Object.fromEntries(query.by.map((k, i) => [k, r[`g${i}`] === null ? NONE : String(r[`g${i}`])])), value: Number(r.value ?? 0) })) }
}

const ITEM_KEYS: Partial<Record<Breakdown, SQL>> = { 'inventory.department': sql`c.department_id`, 'inventory.category': sql`i.category_id`, 'venue': sql`h.venue_id` }

/** Items still on the books, by their home store's venue; a venue scope narrows to it. */
export function countItems(query: MeasureQuery): Answer {
  const scope = query.scope
  if (scope && !('venue' in scope)) return Promise.resolve('unsupported')
  return grouped(query, ITEM_KEYS, sql`count(*)`, sql`FROM inventory_items i JOIN inventory_categories c ON c.id = i.category_id
    JOIN inventory_locations h ON h.id = i.home_location_id WHERE i.state <> 'disposed'${scope ? sql` AND h.venue_id = ${scope.venue}` : sql``}`)
}

const DUE_KEYS: Partial<Record<Breakdown, SQL>> = { 'inventory.inspection-kind': sql`u.kind_id`, 'inventory.department': sql`c.department_id` }
const DUES = sql`FROM inventory_inspection_dues u JOIN inventory_items i ON i.id = u.item_id JOIN inventory_categories c ON c.id = i.category_id
  JOIN inventory_inspection_kinds k ON k.id = u.kind_id LEFT JOIN inventory_inspections n ON n.id = u.last_inspection_id
  WHERE u.applies = 1 AND i.state IN ('active', 'out-of-service') AND k.state = 'active'`

/** Applying dues falling in the period from today on, and not failed (those are overdue). */
export async function countDue(query: MeasureQuery): Answer {
  if (query.scope) return 'unsupported'
  const today = await operatingDayOf(nowMs())
  const from = query.from > today ? query.from : today
  return grouped(query, DUE_KEYS, sql`count(*)`, sql`${DUES} AND coalesce(n.result, '') <> 'fail' AND u.next_due_on >= ${from} AND u.next_due_on <= ${query.to}`)
}

/** Applying dues before today, or failed and waiting for a retest. */
export async function countOverdue(query: MeasureQuery): Answer {
  if (query.scope) return 'unsupported'
  const today = await operatingDayOf(nowMs())
  return grouped(query, DUE_KEYS, sql`count(*)`, sql`${DUES} AND (n.result = 'fail' OR u.next_due_on IS NULL OR u.next_due_on < ${today})`)
}

const DONE_KEYS: Partial<Record<Breakdown, SQL>> = { 'inventory.inspection-kind': sql`n.kind_id`, 'month': sql`substr(n.done_on, 1, 7)` } // not-policy: YYYY-MM of a date

/** Inspections done in the period; a corrected one counts once, as its correction. */
export function countDone(query: MeasureQuery): Answer {
  if (query.scope) return Promise.resolve('unsupported')
  return grouped(query, DONE_KEYS, sql`count(*)`, sql`FROM inventory_inspections n
    WHERE n.done_on >= ${query.from} AND n.done_on <= ${query.to} AND NOT EXISTS (SELECT 1 FROM inventory_inspections s WHERE s.supersedes_id = n.id)`)
}

const LOAN_KEYS: Partial<Record<Breakdown, SQL>> = { 'production': sql`o.production_id`, 'inventory.department': sql`o.department_id` }

/** Loans out now; a production scope narrows to its loans. */
export function countLoansOut(query: MeasureQuery): Answer {
  const scope = query.scope
  if (scope && !('production' in scope)) return Promise.resolve('unsupported')
  return grouped(query, LOAN_KEYS, sql`count(*)`, sql`FROM inventory_loans o WHERE o.state = 'out'${scope ? sql` AND o.production_id = ${scope.production}` : sql``}`)
}
