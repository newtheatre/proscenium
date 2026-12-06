// Which booking a request to the order link routes opens: the one whose link token is in
// x-order-token, or, for a signed-in person, the one whose id is in x-order-id if it is theirs (My
// tickets' Manage link). The id is a header, as the token is, so neither lands in a log.
import { getRequestHeader, type RequestEvent } from 'nuxt/server'
import { sql } from 'drizzle-orm'
import { first, inAccountScope, useDb, type Actor } from '#kit'
import { hashOf } from './codes'
import { ORDER, type OrderRow } from './orders'

export function orderKeyOf(event: RequestEvent, actor: Actor): OrderKey {
  const token = getRequestHeader(event, 'x-order-token')
  if (token) return { token }
  const orderId = getRequestHeader(event, 'x-order-id')
  if (orderId) return { orderId, accountId: actor.kind === 'person' ? actor.accountId ?? null : null }
  return { token: '' }
}

/**
 * How a booking is opened: by the token in the link from its messages, or by its id for the signed-in
 * person whose booking it is (through the account scope, so a booking on an account merged into
 * theirs opens too). Anyone else gets what a wrong link gets, so an id tells them nothing.
 */
export type OrderKey = { token: string } | { orderId: string, accountId: string | null }

export async function orderFor(key: OrderKey): Promise<OrderRow | null> {
  if ('token' in key) return key.token ? await first<OrderRow>(`${ORDER} WHERE link_token_hash = ? AND state <> 'basket'`, await hashOf(key.token)) : null
  if (!key.orderId || !key.accountId) return null
  const own = await useDb().get<{ id: string }>(sql`SELECT id FROM box_office_orders
    WHERE id = ${key.orderId} AND state <> 'basket' AND ${inAccountScope('account_id', key.accountId)}`)
  return own ? await first<OrderRow>(`${ORDER} WHERE id = ?`, own.id) : null
}
