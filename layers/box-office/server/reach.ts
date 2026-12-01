// A search a fact allowed keeps to the performances the fact holds on now (0009): a steward on
// tonight's shift finds tonight's bookings, never every booking. A grant allowed: no limit (null).
import { sql } from 'drizzle-orm'
import { all, factReach, type Actor } from '#kit'
import { orders } from './db/schema'

export async function performancesReached(actor: Actor): Promise<string[] | null> {
  const reach = await factReach(actor)
  if (!reach) return null
  return reach.type === 'core.performance' ? reach.ids : []
}

const LINES_REACHED = 'SELECT order_id FROM box_office_order_lines WHERE performance_id IN (SELECT value FROM json_each(?))'

/** For a query on orders: only bookings with a line for a performance reached. */
export const ordersReached = (reached: string[] | null) =>
  reached === null ? undefined : sql`${orders.id} IN (SELECT order_id FROM box_office_order_lines WHERE performance_id IN (SELECT value FROM json_each(${JSON.stringify(reached)})))`

/** The bookings found that are for a performance reached, in their order. */
export async function keepReached<T>(found: T[], idOf: (row: T) => string, reached: string[] | null): Promise<T[]> {
  if (reached === null || !found.length) return found
  const kept = new Set((await all<{ order_id: string }>(`${LINES_REACHED} AND order_id IN (SELECT value FROM json_each(?))`, JSON.stringify(reached), JSON.stringify(found.map(idOf)))).map(r => r.order_id))
  return found.filter(row => kept.has(idOf(row)))
}
