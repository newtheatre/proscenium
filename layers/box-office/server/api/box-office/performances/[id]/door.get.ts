// The door list for one performance (Box office specification, part 6, "Door list"; BO-40): each
// order holding valid tickets for it, with how many are used, searched by booking reference or by
// the buyer's name or address through findAccounts. Those still to arrive are the default view.
// A reservation not yet paid for is listed too, as Not paid, with its tickets and what is owed, so
// the door can find it by name and send them to the till (D3, box office review); it is never
// "arrived", since nobody on it can be admitted until it is paid. One released unpaid stays listed,
// as Released, so the door can send its buyer to the till to be seated again if seats are free.
import { and, count, eq, or, sql } from 'drizzle-orm'
import { getQuery, getRouterParam } from 'nuxt/server'
import { defineRoute, inAccountScope, notSetAside, readListQuery, searchWords, useDb } from '#kit'
import { accountLabels, findAccounts, getPerformance } from '#modules/core'
import { orders } from '../../../../db/schema'
import source, { unusedTickets } from '../../../../lists/door-list'
import { doorList } from '../../../../../shared/lists'

const REFERENCE = /^[A-Z0-9-]{4,20}$/ // not-policy: the shape a booking reference can take

export default defineRoute({
  ability: 'box-office.ticket.admit',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { record, actor, unit }) => {
  const performanceId = record!.id!
  await getPerformance(performanceId)
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const typed = ((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim()
  const read = await readListQuery({ ...query, q: undefined }, source)
  const { words, ignoredWords, searchTooShort } = searchWords(typed)
  const reference = typed.toUpperCase()
  const byReference = REFERENCE.test(reference) ? eq(orders.reference, reference) : undefined
  const byBuyer = words.length ? sql`${orders.accountId} IN (${await findAccounts(unit.view(), actor, typed, doorList.id)})` : undefined
  // The unary plus keeps each count on the order's own lines, not on every ticket of the performance.
  const tickets = sql`(SELECT count(*) FROM box_office_tickets k JOIN box_office_order_lines l ON l.id = k.order_line_id
    WHERE l.order_id = box_office_orders.id AND +k.performance_id = ${performanceId} AND k.state = 'valid')`
  const reserved = sql`(SELECT count(*) FROM box_office_order_lines l WHERE l.order_id = box_office_orders.id AND +l.performance_id = ${performanceId}
    AND l.kind = 'ticket' AND l.state = 'live' AND (box_office_orders.state IN ('reserved', 'awaiting_payment')
      OR (box_office_orders.state = 'expired' AND box_office_orders.reserved_at IS NOT NULL)))`
  // BO-19: a buyer on the access scheme who shares with front of house on the night (core's on-the-night
  // purpose, as Needs tonight reads it), through the scope. Only the mark: the needs stay with that panel.
  const access = sql<number>`EXISTS (SELECT 1 FROM core_access_shares s JOIN core_access_profiles p ON p.account_id = s.account_id
    WHERE ${inAccountScope(sql`s.account_id`, sql`box_office_orders.account_id`)} AND s.purpose = 'box-office.on-the-night' AND p.status = 'accepted'
      AND ${notSetAside('core_access_shares', 's.rowid')} AND ${notSetAside('core_access_profiles', 'p.rowid')})`
  const arrived = read.filters.arrived
  // The performance's orders by subquery on its lines' index, so the counts below run for those alone.
  const ofPerformance = sql`${orders.id} IN (SELECT order_id FROM box_office_order_lines WHERE performance_id = ${performanceId})`
  const where = and(
    read.where(),
    ofPerformance,
    sql`(${tickets} > 0 OR ${reserved} > 0)`,
    arrived === undefined ? undefined : arrived ? sql`${unusedTickets(performanceId)} = 0 AND ${reserved} = 0` : sql`(${unusedTickets(performanceId)} > 0 OR ${reserved} > 0)`,
    typed ? (or(byReference, byBuyer) ?? sql`0`) : undefined,
  )

  const db = useDb()
  const found = await db.select({ id: orders.id, reference: orders.reference, accountId: orders.accountId, channel: orders.channel, at: sql<number>`coalesce(${orders.confirmedAt}, ${orders.createdAt})`, totalMinor: orders.totalMinor, currency: orders.currency, state: orders.state, tickets, reserved, unused: unusedTickets(performanceId), access })
    .from(orders).where(where).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(orders).where(where) as [{ n: number }]
  const buyers = await accountLabels(found.flatMap(o => o.accountId ? [o.accountId] : []))
  const rows = found.map(o => doorRow(o, o.accountId ? buyers[o.accountId] ?? null : null))
  return { rows, total, dropped: read.dropped, ignoredWords, searchTooShort }
})

interface Found { id: string, reference: string, accountId: string | null, channel: string, at: number, totalMinor: number, currency: string, state: string, tickets: unknown, reserved: unknown, unused: unknown, access: unknown }

function doorRow(o: Found, buyer: string | null) {
  const unpaid = Number(o.reserved) > 0
  return {
    id: o.id, reference: o.reference, buyer, channel: o.channel, at: Number(o.at),
    tickets: unpaid ? Number(o.reserved) : Number(o.tickets), admitted: unpaid ? 0 : Number(o.tickets) - Number(o.unused),
    ...unpaid ? { unpaid: { amountDueMinor: o.totalMinor, currency: o.currency } } : {},
    ...o.state === 'expired' ? { released: true } : {},
    ...o.access ? { access: true } : {},
  }
}
