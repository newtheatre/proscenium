// What waits for a person (part 5, S16): counts beside the console entries and on the home cards,
// each over the departments where they hold the ability that acts on it.
import { first, nowMs, type Actor } from '#kit'
import { operatingDayOf } from '#modules/core'
import { departmentsFor } from './reading'

type Ability = Parameters<typeof departmentsFor>[1]

async function within(actor: Actor, ability: Ability, count: (ids: string) => Promise<number>): Promise<number> {
  const ids = (await departmentsFor(actor, ability)).map(d => d.id)
  return ids.length ? await count(JSON.stringify(ids)) : 0
}
const value = async (query: string, ...params: unknown[]) => (await first<{ n: number }>(query, ...params))?.n ?? 0
const IN = 'IN (SELECT value FROM json_each(?))'

/** Loan requests waiting for a decision, for whoever may approve them. */
export const loansRequested = (actor: Actor) => within(actor, 'inventory.loan.approve', ids =>
  value(`SELECT count(*) AS n FROM inventory_loans WHERE state = 'requested' AND department_id ${IN}`, ids))

/** Loans out past their due-back day, for whoever works the kit desk. */
export const loansOverdue = (actor: Actor) => within(actor, 'inventory.loan.issue', ids =>
  value(`SELECT count(*) AS n FROM inventory_loans WHERE state = 'out' AND due_back_at < ? AND department_id ${IN}`, nowMs(), ids))

const DUES = `SELECT count(*) AS n FROM inventory_inspection_dues u JOIN inventory_items i ON i.id = u.item_id JOIN inventory_categories c ON c.id = i.category_id
  JOIN inventory_inspection_kinds k ON k.id = u.kind_id LEFT JOIN inventory_inspections n ON n.id = u.last_inspection_id
  WHERE u.applies = 1 AND i.state IN ('active', 'out-of-service') AND k.state = 'active' AND c.department_id ${IN}`

/** Inspections overdue or failed, for whoever records them. */
export const inspectionsOverdue = (actor: Actor) => within(actor, 'inventory.inspection.record', async ids =>
  value(`${DUES} AND (n.result = 'fail' OR u.next_due_on IS NULL OR u.next_due_on < ?)`, ids, await operatingDayOf(nowMs())))

/** Inspections due by the end of this month, overdue ones included. */
export const inspectionsThisMonth = (actor: Actor) => within(actor, 'inventory.inspection.record', async ids =>
  value(`${DUES} AND (n.result = 'fail' OR u.next_due_on IS NULL OR u.next_due_on <= date(?, 'start of month', '+1 month', '-1 day'))`, ids, await operatingDayOf(nowMs())))
