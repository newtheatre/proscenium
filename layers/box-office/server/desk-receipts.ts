// After a desk sale: what was just sold, sending or assigning its tickets, a receipt link for each person
// who paid, and the tickets to print.
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, requireAbility, useContext, type UnitView } from '#kit'
import { accountLabel, addressFor, canonicalAccount, findOrCreateAccount, getPerformance, placeName } from '#modules/core'
import { passSalesOn } from './pass-sales'
import { claimSeats } from './capacity'
import { hashOf, newReference, randomToken } from './codes'
import { sendTickets } from './confirm'
import { siteUrl } from './links'
import { doorCodesForOrder, issueTickets, ticketNumbers } from './tickets'
import { liveLines, ORDER, type OrderRow } from './orders'
import { withSections } from './line-names'
import { moveTicketSavings } from './promotions'

import { CHANGED, pickedBuyer } from './desk-sale'
import { showOf } from './desk-find'

export interface DeskSold {
  orderId: string
  reference: string
  /** Who the tickets were sent to, as Identity names them; null for a sale with nobody's details. */
  buyer: string | null
  performance: { id: string, title: string, startsAt: number } | null
  lines: { id: string, band: string | null, ticketType: string, amountMinor: number, admitted: boolean }[]
  /** Passes sold or paid for: their codes, to hand over when nobody was named to send them to. */
  passes: { name: string, priceName: string, code: string | null, holder: string | null }[]
}

/**
 * What a till payment bought from Box office, for the panel shown after the sale (till proposal,
 * "after the sale"): each booking it paid for, with its reference, tickets and whether each is in.
 */
export async function deskSold(intentId: string): Promise<DeskSold[]> {
  // An order this payment bought, or one whose exchange to dearer tickets it paid the difference on.
  const paid = await all<{ id: string, reference: string, account_id: string | null }>(
    `SELECT id, reference, account_id FROM box_office_orders
      WHERE (intent_id = ?1 OR id IN (SELECT order_id FROM box_office_exchanges WHERE intent_id = ?1)) AND state = 'confirmed' ORDER BY created_at`, intentId)
  return Promise.all(paid.map(async (order) => {
    const lines = await withSections(await all<{ id: string, performance_id: string, ticket_type_id: string, band_name: string | null, type_name: string, amount_minor: number, admitted_at: number | null }>(
      `SELECT l.id, l.performance_id, l.ticket_type_id, CASE WHEN (SELECT count(*) FROM box_office_bands o WHERE o.production_id = b.production_id) > 1 THEN b.name END AS band_name,
          COALESCE(CASE WHEN l.price_id IS NULL THEN (SELECT y.name || ' entry' FROM box_office_pass_redemptions d JOIN box_office_passes p ON p.id = d.pass_id JOIN box_office_pass_types y ON y.id = p.pass_type_id WHERE d.id = l.pass_redemption_id) END, t.name) AS type_name, l.amount_minor, k.admitted_at
        FROM box_office_order_lines l JOIN box_office_ticket_types t ON t.id = l.ticket_type_id JOIN box_office_bands b ON b.id = l.band_id
        LEFT JOIN box_office_tickets k ON k.order_line_id = l.id AND k.state = 'valid'
        WHERE l.order_id = ? AND l.kind = 'ticket' AND l.state = 'live' ORDER BY l.id`, order.id))
    const performance = lines[0] ? { id: lines[0].performance_id, ...await showOf(lines[0].performance_id) } : null
    return {
      orderId: order.id,
      reference: order.reference,
      buyer: order.account_id ? await accountLabel(order.account_id) : null,
      performance,
      lines: lines.map(l => ({ id: l.id, band: l.band_name, ticketType: l.type_name, amountMinor: l.amount_minor, admitted: l.admitted_at !== null })),
      passes: await Promise.all((await passSalesOn(order.id)).map(async p => ({ name: p.name, priceName: p.priceName, code: p.code, holder: p.accountId ? await accountLabel(p.accountId) : null }))),
    }
  }))
}

/**
 * Emails the tickets of a desk sale made with nobody's details, when the buyer asks after paying.
 * The order joins the account for the address, or the person picked, as if given at the sale, and
 * the message links to the booking, which shows the tickets' codes. Once an order has a buyer this is
 * refused: it was sent to them already.
 */
export async function sendDeskTickets(unit: UnitView, orderId: string, to: { email?: string, accountId?: string }): Promise<{ buyer: string }> {
  const order = await first<OrderRow>(`${ORDER} WHERE id = ?`, orderId)
  if (!order) refuse('box-office.order.not-found', 'There is no such order.', { status: 404 })
  if (order.state !== 'confirmed') refuse('box-office.desk.not-sold', 'These tickets are not paid for yet.', { status: 409 })
  if (order.account_id) refuse('box-office.desk.already-sent', 'These tickets were sent to the buyer already.', { status: 409, remedy: 'Send them again from the booking\'s page.' })
  const lines = await liveLines(order.id)
  if (!lines.length) refuse(CHANGED.code, CHANGED.reason, { status: 409, remedy: CHANGED.remedy })
  await requireAbility(useContext().actor, 'box-office.order.sell', ['core.performance', lines[0]!.performance_id])
  const accountId = to.accountId ? await pickedBuyer(to.accountId) : (await findOrCreateAccount(unit, { address: to.email!, origin: 'guest' })).accountId
  const token = randomToken()
  const at = nowMs()
  unit.add(sql`UPDATE box_office_orders SET account_id = ${accountId}, link_token_hash = ${await hashOf(token)}, updated_at = ${at}
    WHERE id = ${order.id} AND state = 'confirmed' AND account_id IS NULL`).expect(1, { code: 'box-office.desk.already-sent', reason: 'These tickets were sent to the buyer already.' })
  await sendTickets(unit, order, lines, { accountId, token, dedupeKey: `confirmed:${order.id}` })
  unit.audit({ action: 'update', record: ['box-office.order', order.id], detail: { sentAfterSale: true } })
  return { buyer: await accountLabel(accountId) }
}

/**
 * Gives a booking nobody owns to a person, from its console page: one sold at the desk with nobody's
 * details, found later to be someone's (Matt, 19 November). Nobody is emailed unless staff ask, and
 * then only a paid booking's tickets are sent. A pass sold on it to nobody in particular becomes theirs.
 */
export async function assignBuyer(unit: UnitView, orderId: string, to: { email?: string, accountId?: string }, send: boolean): Promise<{ buyer: string, sent: boolean }> {
  const order = await first<OrderRow>(`${ORDER} WHERE id = ?`, orderId)
  if (!order || order.state === 'basket') refuse('box-office.order.not-found', 'There is no such order.', { status: 404 })
  if (!['reserved', 'awaiting_payment', 'confirmed'].includes(order.state)) refuse('box-office.order.not-assignable', 'Only a booking that still stands can be given to somebody.', { status: 409 })
  if (order.account_id) refuse('box-office.order.has-buyer', 'This booking is somebody\'s already.', { status: 409, remedy: 'Reload to see whose.' })
  const lines = await liveLines(order.id)
  if (send && (order.state !== 'confirmed' || !lines.length)) refuse('box-office.order.nothing-to-send', 'Only the tickets of a paid booking can be emailed.', { status: 422, fields: { send: 'not-paid' } })
  const accountId = to.accountId ? await canonicalAccount(to.accountId) : (await findOrCreateAccount(unit, { address: to.email!, origin: 'guest' })).accountId
  if (send && to.accountId && !await addressFor(accountId, 'audience')) refuse('box-office.desk.no-address', 'There is no email address for this person, so the tickets cannot be sent.', { status: 422, remedy: 'Leave the tickets unsent, or type their email address instead.' })
  const at = nowMs()
  const token = send ? randomToken() : null
  unit.add(sql`UPDATE box_office_orders SET account_id = ${accountId}, link_token_hash = coalesce(${token ? await hashOf(token) : null}, link_token_hash), updated_at = ${at}
    WHERE id = ${order.id} AND state = ${order.state} AND account_id IS NULL`).expect(1, { code: 'box-office.order.has-buyer', reason: 'This booking has just changed.', remedy: 'Reload to see it as it is now.' })
  unit.add(sql`UPDATE box_office_passes SET account_id = ${accountId}, updated_at = ${at}
    WHERE account_id IS NULL AND order_line_id IN (SELECT id FROM box_office_order_lines WHERE order_id = ${order.id} AND kind = 'pass_sale' AND state = 'live')`)
  if (send) await sendTickets(unit, order, lines, { accountId, token: token!, dedupeKey: `confirmed:${order.id}` })
  unit.audit({ action: 'update', record: ['box-office.order', order.id], detail: { assignedTo: accountId, sent: send } })
  return { buyer: await accountLabel(accountId), sent: send }
}

/**
 * The till's receipt is going to one person, for a paid sale with this order in it (Matt, 18
 * November: one receipt, which carries the tickets). The receipt links to a booking showing that
 * person's tickets and their codes, so no separate tickets email is sent:
 * - the whole sale's buyer, or the last person of a split sale to have their receipt sent, gets this
 *   booking, when it was made with nobody's details, as if they had been given at the sale;
 * - anyone else of a split sale has their tickets moved to a booking of their own, made for them now
 *   (each receipt is sent in a unit of its own, so this has room), at the prices they paid.
 * A booking that already has a buyer (a reservation, or a sale to someone the seller found) was sent
 * its tickets when it was confirmed: its first person keeps them there, and the receipt adds nothing.
 * A share is left where it is rather than leave a companion ticket without the ticket it accompanies.
 */
export async function deskReceiptLink(unit: UnitView, orderId: string, person: { position: number, to: { accountId?: string, email?: string }, items: { line: number, key: string | null, quantity: number }[] }): Promise<{ label: string, url: string } | null> {
  const order = await first<OrderRow & { split_from_id: string | null }>(`${ORDER.replace(' FROM ', ', split_from_id FROM ')} WHERE id = ?`, orderId)
  if (!order || order.state !== 'confirmed') return null
  // Every ticket line the order was made with, in the order the till's summary listed them; those
  // given to someone else since are no longer live here.
  const made = await all<{ id: string, state: string, ticket_type_id: string, performance_id: string, amount_minor: number }>(
    "SELECT id, state, ticket_type_id, performance_id, amount_minor FROM box_office_order_lines WHERE order_id = ? AND kind = 'ticket' ORDER BY rowid", order.id)
  const live = made.filter(l => l.state === 'live')
  const mine = person.position === 0
    ? live
    : [...new Set(person.items.flatMap(i => (i.key ? [made.find(l => l.id === i.key)] : made.slice(i.line, i.line + i.quantity))))].flatMap(l => (l && l.state === 'live' ? [l] : []))
  if (!mine.length) return null
  const rest = live.filter(l => !mine.includes(l))
  if (order.account_id) {
    if (person.position <= 1) return null
  }
  else if (!rest.length) return joinBuyer(unit, order.id, person.to)
  const companions = new Set((await all<{ id: string }>("SELECT id FROM box_office_ticket_types WHERE kind = 'companion' OR needs_paid_ticket = 1")).map(t => t.id))
  const alone = (ls: typeof live) => ls.every(l => companions.has(l.ticket_type_id))
  if (alone(mine) || alone(rest)) return null
  const accountId = person.to.accountId ?? (await findOrCreateAccount(unit, { address: person.to.email!, origin: 'guest' })).accountId
  const { token } = await splitPaid(unit, order, mine.map(l => l.id), accountId)
  return { label: 'Show my tickets', url: await siteUrl(`/book/order/${token}`) }
}

/** Gives a desk booking nobody owns yet to the person its receipt goes to, and the link to it. */
async function joinBuyer(unit: UnitView, orderId: string, buyer: { accountId?: string, email?: string }): Promise<{ label: string, url: string }> {
  const accountId = buyer.accountId ?? (await findOrCreateAccount(unit, { address: buyer.email!, origin: 'guest' })).accountId
  const token = randomToken()
  unit.add(sql`UPDATE box_office_orders SET account_id = ${accountId}, link_token_hash = ${await hashOf(token)}, updated_at = ${nowMs()}
    WHERE id = ${orderId} AND account_id IS NULL`).expect(1, { code: 'box-office.desk.already-sent', reason: 'These tickets were sent to the buyer already.' })
  unit.audit({ action: 'update', record: ['box-office.order', orderId], detail: { sentWithReceipt: true } })
  return { label: 'Show my tickets', url: await siteUrl(`/book/order/${token}`) }
}

const MOVED = { code: 'box-office.order.lines-changed', reason: 'These tickets have just changed.' }

/**
 * Moves some tickets of a paid booking to a new booking of their own for `accountId`, paid by the
 * same payment (one person's share of a split till sale). As splitting a reservation does, a line
 * keeps its order and its claim, so each ticket moves as a new line saying which it replaces, at the
 * same price, with its seat let go and taken again and any promo code's use moved with it in the
 * same batch. The old tickets are void and new ones issued, admitted if the sale was; nobody has
 * been sent the old ones. The booking's total and deferred income are unchanged in sum.
 */
async function splitPaid(unit: UnitView, order: OrderRow, lineIds: string[], accountId: string): Promise<{ orderId: string, token: string }> {
  const at = nowMs()
  const ids = JSON.stringify(lineIds)
  const lines = await all<{ id: string, performance_id: string, amount_minor: number, pool_id: string, promo_redemption_id: string | null }>(
    `SELECT l.id, l.performance_id, l.amount_minor, c.pool_id, l.promo_redemption_id FROM box_office_order_lines l JOIN box_office_claims c ON c.id = l.claim_id
      WHERE l.order_id = ? AND l.state = 'live' AND l.id IN (SELECT value FROM json_each(?)) ORDER BY l.rowid`, order.id, ids)
  if (lines.length !== lineIds.length) refuse(MOVED.code, MOVED.reason, { status: 409 })
  const orderId = newId('ord')
  const holdId = newId('hold')
  const token = randomToken()
  const movedMinor = lines.reduce((sum, l) => sum + l.amount_minor, 0)
  unit.add(sql`INSERT INTO box_office_orders (id, reference, channel, state, account_id, signed_in, access_note, currency, total_minor, reserved_at, split_from_id, intent_id, session_id, sold_by, admit_on_payment, keep, created_at, updated_at)
    SELECT ${orderId}, ${newReference()}, channel, 'basket', ${accountId}, 0, access_note, currency, ${movedMinor}, reserved_at, id, intent_id, session_id, sold_by, admit_on_payment, 0, ${at}, ${at}
      FROM box_office_orders WHERE id = ${order.id} AND state = 'confirmed'`).expect(1, MOVED)
  unit.add(sql`UPDATE box_office_orders SET state = 'confirmed', confirmed_at = ${at}, link_token_hash = ${await hashOf(token)} WHERE id = ${orderId} AND state = 'basket'`).expect(1)
  unit.add(sql`UPDATE box_office_orders SET total_minor = total_minor - ${movedMinor}, updated_at = ${at} WHERE id = ${order.id} AND state = 'confirmed'`).expect(1, MOVED)
  unit.add(sql`INSERT INTO box_office_holds (id, kind, order_id, held_by, created_at, updated_at) VALUES (${holdId}, 'payment', ${orderId}, ${order.sold_by}, ${at}, ${at})`)
  unit.add(sql`UPDATE box_office_tickets SET state = 'void', void_reason = 'reissued', updated_at = ${at} WHERE state = 'valid' AND order_line_id IN (SELECT value FROM json_each(${ids}))`)
  unit.add(sql`UPDATE box_office_claims SET state = 'released', released_at = ${at}, release_reason = 'exchanged'
    WHERE state = 'confirmed' AND id IN (SELECT claim_id FROM box_office_order_lines WHERE order_id = ${order.id} AND state = 'live' AND id IN (SELECT value FROM json_each(${ids})))`).expect(lines.length, MOVED)
  unit.add(sql`UPDATE box_office_order_lines SET state = 'exchanged', updated_at = ${at}
    WHERE order_id = ${order.id} AND state = 'live' AND id IN (SELECT value FROM json_each(${ids}))`).expect(lines.length, MOVED)
  const claimed = (await claimSeats(unit, { holdId, requests: lines.map(l => ({ poolId: l.pool_id, quantity: 1 })), state: 'confirmed', expiresAt: null })).flat()
  // A promotion's use goes with the seat it was given for, counted once.
  const savings = await moveTicketSavings(unit, orderId, lines.map((l, i) => ({ redemptionId: l.promo_redemption_id, claimId: claimed[i]! })))
  const moved = lines.map((l, i) => ({ old: l.id, id: newId('orl'), claim: claimed[i]!, redemption: l.promo_redemption_id ? savings.get(l.promo_redemption_id) ?? l.promo_redemption_id : null }))
  unit.add(sql`INSERT INTO box_office_order_lines (id, order_id, kind, performance_id, band_id, ticket_type_id, claim_id, price_id, list_minor, discount_minor, amount_minor, promo_redemption_id, pass_redemption_id, comp_request_id, requirement_ref, requirement_account_id, requirement_evidence_id, replaces_line_id, state, created_at, updated_at)
    SELECT json_extract(m.value, '$.id'), ${orderId}, l.kind, l.performance_id, l.band_id, l.ticket_type_id, json_extract(m.value, '$.claim'), l.price_id, l.list_minor, l.discount_minor, l.amount_minor, json_extract(m.value, '$.redemption'), l.pass_redemption_id, l.comp_request_id, l.requirement_ref, l.requirement_account_id, l.requirement_evidence_id, l.id, 'live', ${at}, ${at}
      FROM json_each(${JSON.stringify(moved)}) m JOIN box_office_order_lines l ON l.id = json_extract(m.value, '$.old')`).expect(lines.length, MOVED)
  await issueTickets(unit, moved.map((m, i) => ({ id: m.id, performance_id: lines[i]!.performance_id })), order.admit_on_payment && order.sold_by ? { by: order.sold_by, at } : undefined)
  unit.audit({ action: 'update', record: ['box-office.order', order.id], detail: { splitTo: orderId, tickets: lines.length, paidApart: true } })
  unit.announce('box-office.order.confirmed', { orderId, performanceIds: [...new Set(lines.map(l => l.performance_id))] }, { record: ['box-office.order', orderId] })
  return { orderId, token }
}

export interface PrintedTicket {
  lineId: string
  /** The short number a person reads off it, `K7MPQ2XR-1`. */
  number: string
  production: string
  startsAt: number
  venue: string
  /** The part of the house, where the show has more than one. */
  band: string | null
  ticketType: string
  /** Who it was named for, for a ticket of a type with requirements. */
  holder: string | null
  /** What the door scans; null for a ticket issued before codes were kept. */
  doorCode: string | null
  admitted: boolean
}

/**
 * A paid booking's tickets to print at the till (T3, "print"): each with its show, seats, type,
 * holder, number and the door code to scan. Asks the sell ability of the booking's performance, as
 * emailing them does, since the printout is the tickets themselves.
 */
export async function deskPrintable(orderId: string): Promise<{ reference: string, tickets: PrintedTicket[] }> {
  const order = await first<OrderRow>(`${ORDER} WHERE id = ?`, orderId)
  if (!order) refuse('box-office.order.not-found', 'There is no such order.', { status: 404 })
  if (order.state !== 'confirmed') refuse('box-office.desk.not-sold', 'These tickets are not paid for yet.', { status: 409 })
  const lines = await withSections(await all<{ id: string, performance_id: string, ticket_type_id: string, band_name: string | null, type_name: string, requirement_account_id: string | null }>(
    `SELECT l.id, l.performance_id, l.ticket_type_id, CASE WHEN (SELECT count(*) FROM box_office_bands o WHERE o.production_id = b.production_id) > 1 THEN b.name END AS band_name,
        t.name AS type_name, l.requirement_account_id
      FROM box_office_order_lines l JOIN box_office_ticket_types t ON t.id = l.ticket_type_id JOIN box_office_bands b ON b.id = l.band_id
      WHERE l.order_id = ? AND l.kind = 'ticket' AND l.state = 'live' ORDER BY l.id`, order.id))
  if (!lines.length) refuse(CHANGED.code, CHANGED.reason, { status: 409, remedy: CHANGED.remedy })
  for (const performanceId of new Set(lines.map(l => l.performance_id)))
    await requireAbility(useContext().actor, 'box-office.order.sell', ['core.performance', performanceId])
  const codes = new Map((await doorCodesForOrder(order.id)).map(k => [k.lineId, k]))
  const numbers = await ticketNumbers(order, lines.map(l => l.id))
  const shows = new Map<string, { production: string, startsAt: number, venue: string }>()
  for (const performanceId of new Set(lines.map(l => l.performance_id))) {
    const performance = await getPerformance(performanceId)
    shows.set(performanceId, { production: performance.productionTitle, startsAt: performance.startsAt, venue: await placeName(performance.spaceId) ?? performance.venueName })
  }
  const tickets = await Promise.all(lines.map(async (l, i) => ({
    lineId: l.id,
    number: numbers[i]!,
    ...shows.get(l.performance_id)!,
    band: l.band_name,
    ticketType: l.type_name,
    holder: l.requirement_account_id ? await accountLabel(l.requirement_account_id) : null,
    doorCode: codes.get(l.id)?.doorCode ?? null,
    admitted: codes.get(l.id)?.admitted ?? false,
  })))
  return { reference: order.reference, tickets }
}
