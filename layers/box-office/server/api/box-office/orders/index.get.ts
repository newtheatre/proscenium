// Orders for staff (Box office specification, part 6, "Orders"): every order past the basket, newest
// first, filtered by state and how it was sold, and searched by booking reference or by the buyer's
// name or verified address through findAccounts.
import { and, count, eq, ne, or, sql } from 'drizzle-orm'
import { getQuery } from 'nuxt/server'
import { defineRoute, readListQuery, searchWords, useDb } from '#kit'
import { findAccounts } from '#modules/core'
import { orders } from '../../../db/schema'
import { staffOrderRows } from '../../../order-rows'
import source from '../../../lists/orders'
import { ordersList } from '../../../../shared/lists'
import { ordersReached, performancesReached } from '../../../reach'

const REFERENCE = /^[A-Z0-9-]{4,20}$/ // not-policy: the shape a booking reference can take

export default defineRoute({ ability: 'box-office.order.view', rateLimit: 'default' }, async (event, { actor, unit }) => {
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const typed = ((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim()
  const read = await readListQuery({ ...query, q: undefined }, source)
  const { words, ignoredWords, searchTooShort } = searchWords(typed)
  const reference = typed.toUpperCase()
  const byReference = REFERENCE.test(reference) ? eq(orders.reference, reference) : undefined
  const byBuyer = words.length ? sql`${orders.accountId} IN (${await findAccounts(unit.view(), actor, typed, ordersList.id)})` : undefined
  const where = and(read.where(), ne(orders.state, 'basket'), typed ? (or(byReference, byBuyer) ?? sql`0`) : undefined, ordersReached(await performancesReached(actor)))

  const db = useDb()
  const found = await db.select({
    id: orders.id, reference: orders.reference, state: orders.state, channel: orders.channel, accountId: orders.accountId,
    currency: orders.currency, totalMinor: orders.totalMinor, createdAt: orders.createdAt,
  }).from(orders).where(where).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(orders).where(where) as [{ n: number }]

  const rows = await staffOrderRows(found)
  return { rows, total, dropped: read.dropped, ignoredWords, searchTooShort }
})
