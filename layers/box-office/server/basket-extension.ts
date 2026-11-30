// More time on a basket (BO-24; part 3, "One extension"): in the basket's last minute the buyer may add
// `baskets.extend-by` to the hold, once. One batch moves the order's end and every held claim's,
// guarded on an unexpired basket not yet extended. At nought the offer is not made.
import { first, nowMs, refuse, useSetting, type UnitView } from '#kit'
import { hashOf } from './codes'
import { RAN_OUT } from './orders'

const LAST_MINUTE = 60_000 // not-policy: the extension is offered only in the basket's last minute, as the spec says
const SECOND = 1000 // not-policy: seconds to milliseconds

/** How long an extension of this basket would add, in seconds, or null when none is on offer. */
export async function extensionOffered(order: { state: string, extended_at: number | null }): Promise<number | null> {
  const by = await useSetting('box-office.baskets.extend-by') as number
  return order.state === 'basket' && order.extended_at === null && by > 0 ? by : null
}

export async function extendBasket(unit: UnitView, orderId: string, token: string, at = nowMs()): Promise<{ expiresAt: number }> {
  const order = await first<{ state: string, expires_at: number | null, extended_at: number | null }>('SELECT state, expires_at, extended_at FROM box_office_orders WHERE id = ? AND basket_token_hash = ?', orderId, await hashOf(token))
  if (!order) refuse('box-office.basket.not-found', 'There is no such basket.', { status: 404 })
  if (order.state !== 'basket' || order.expires_at === null || order.expires_at <= at) refuse(RAN_OUT.code, RAN_OUT.reason, { status: 409, remedy: RAN_OUT.remedy })
  const by = await extensionOffered(order)
  if (by === null) refuse('box-office.basket.no-more-time', 'This basket cannot be given more time.', { status: 409, remedy: 'Check out before the time runs out.' })
  if (order.expires_at - at > LAST_MINUTE) refuse('box-office.basket.not-yet', 'More time is offered in the basket\'s last minute.', { status: 409 })
  const add = by * SECOND
  unit.add({
    sql: "UPDATE box_office_orders SET expires_at = expires_at + ?, extended_at = ?, updated_at = ? WHERE id = ? AND state = 'basket' AND extended_at IS NULL AND expires_at > ?",
    params: [add, at, at, orderId, at],
  }).expect(1, { code: 'box-office.basket.no-more-time', reason: 'This basket cannot be given more time.' })
  // A wheelchair space's seats are claims of the same hold, so they move with it.
  unit.add({
    sql: "UPDATE box_office_claims SET expires_at = expires_at + ? WHERE state = 'held' AND expires_at > ? AND hold_id IN (SELECT id FROM box_office_holds WHERE order_id = ? AND kind = 'basket')",
    params: [add, at, orderId],
  })
  unit.audit({ action: 'update', record: ['box-office.order', orderId], detail: { extendedBy: by } })
  return { expiresAt: order.expires_at + add }
}
