// Telling the people who have booked when a show's guidance gains something they would want to know
// first (C-57; the content warnings proposal, "Box office and Communications"). Effects are named,
// as they are public safety information; content warnings never are, because an inbox is not
// private: the message only says that some were added and links to the page.
import { all, nowMs, useSetting, type UnitView } from '#kit'
import { beforeYouCome, notify, productionNames } from '#modules/core'
import { ORDER, type OrderRow } from './orders'

/** Account-held orders with live tickets for a performance of this production that has not started. */
function upcomingBookings(productionId: string, now: number): Promise<OrderRow[]> {
  return all<OrderRow>(
    `${ORDER} WHERE state IN ('reserved', 'confirmed') AND account_id IS NOT NULL AND id IN (
       SELECT l.order_id FROM box_office_order_lines l JOIN core_performances f ON f.id = l.performance_id
        WHERE f.production_id = ? AND f.state = 'scheduled' AND f.starts_at > ? AND l.kind = 'ticket' AND l.state = 'live')
      ORDER BY id`,
    productionId, now,
  )
}

export async function guidanceAdded(unit: UnitView, productionId: string, added: { effectTermIds: string[], depicted: boolean }, eventId: string): Promise<void> {
  if (!added.effectTermIds.length && !added.depicted) return
  const block = await beforeYouCome(productionId)
  if (!block) return
  const effects = block.effects.filter(e => added.effectTermIds.includes(e.termId)).map(e => e.label)
  const lines = [
    effects.length ? `It now uses ${effects.join(', ').toLowerCase()}${effects.length === 1 ? '' : ' (each of these is new)'}.` : '',
    added.depicted ? 'Its content warnings have changed.' : '',
  ].filter(Boolean)
  const bookings = await upcomingBookings(productionId, nowMs())
  if (!bookings.length) return
  const show = (await productionNames([productionId])).get(productionId)?.title ?? ''
  const size = await useSetting('core.units.set-rows-limit') as number
  for (let i = 0; i < bookings.length; i += size) {
    await notify(unit, 'box-office.guidance-added', {
      to: bookings.slice(i, i + size).map(order => ({
        accountId: order.account_id!,
        variables: { reference: order.reference },
        dedupeKey: `guidance-added:${order.id}:${eventId}`,
        subject: ['box-office.order', order.id],
      })),
      variables: { show, what: lines.join(' '), pageUrl: block.pageUrl },
    })
  }
}
