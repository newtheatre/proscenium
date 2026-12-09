// The desk's reservations (R-3, R-4, R-5, BO-34): reserving the till's sale to pay later, and changing a
// reservation to who came, splitting it, or confirming it when nothing is left to pay.
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, requireAbility, useContext, useSetting, type UnitView } from '#kit'
import { canonicalAccount, findOrCreateAccount } from '#modules/core'
import { priceAtTill, type TillPricing } from '#modules/payments'
import { passSalesMinor } from './pass-sales'
import { pricedLines, type BasketLineInput } from './baskets'
import { entitle } from './entitlement'
import { sellableTypes } from './ticket-types'
import { claimSeats } from './capacity'
import { carryPassEntries } from './pass-entries'
import { newReference } from './codes'
import { confirmOrder } from './confirm'
import { reserveBasket } from './reservations'
import { cancellations, orderLines } from './db/schema'
import { liveLines, ORDER, type OrderRow } from './orders'
import { pricesFor } from './prices'
import { moveTicketSavings, releaseTicketSavings } from './promotions'
import { dropFee, feeMinorOf } from './fees'

import { CHANGED, deskItems, deskSale, forPerformance, panelInput, passHolderOf, pickedBuyer, reservation, sellingAtDesk, writeDeskOrder } from './desk-sale'

const RESERVE_HOLD = 2 * 60_000 // not-policy: the basket is reserved by the request that writes it; this only has to outlast it

export interface DeskReservation { orderId: string, accountId: string, madeWith: { address: string } | null, address?: string | null }

/**
 * A booking taken for somebody at the desk or by phone and reserved to pay later (BO-34, as cut to
 * the reservation path; part 4, "basket to reserved"), under the rules a buyer's own reservation
 * keeps: the per-person limit, the release before the start, and what a pass still owes riding on
 * it. Written as a basket in a unit of its own; `reserveForBuyer` reserves it in the next.
 */
export async function prepareDeskReservation(unit: UnitView, input: { sale: unknown, expectedTotalMinor: number, accountId?: string, email?: string, pricing?: TillPricing }): Promise<DeskReservation> {
  const actor = useContext().actor
  const parsed = panelInput(input.sale)
  if (!('sale' in parsed)) refuse('box-office.desk.bad-input', 'The box office panel was not filled in properly.', { status: 422 })
  const sale = parsed.sale
  await requireAbility(actor, 'box-office.order.sell', ['core.performance', sale.performanceId])
  if (!forPerformance(sale) || sale.collect?.length)
    refuse('box-office.desk.reserve-nothing', 'Only tickets for a performance can be reserved.', { status: 422, remedy: 'Take payment for a pass on its own at the till.' })
  const at = nowMs()
  // Priced as the till priced it, so a reservation gets the sale's offers and codes; `writeOrder` redeems them.
  const priced = await priceAtTill(() => deskItems({ input: input.sale }), input.pricing)
  const plan = await deskSale(sale, at, priced ?? undefined)
  if (plan.totalMinor !== input.expectedTotalMinor) {
    const say = (minor: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: plan.currency }).format(minor / 100) // not-policy: minor units to units
    refuse('box-office.order.total-changed', `The reservation comes to ${say(plan.totalMinor)}, not the ${say(input.expectedTotalMinor)} shown.`, { status: 409, remedy: 'Check what is in the sale and reserve again.' })
  }
  let accountId: string
  let madeWith: { address: string } | null = null
  if (input.accountId) {
    accountId = await pickedBuyer(input.accountId)
  }
  else if (input.email) {
    const found = await findOrCreateAccount(unit, { address: input.email, origin: 'guest' })
    accountId = found.accountId
    madeWith = found.madeWith ?? null
  }
  else {
    // With nobody named, a reservation on passes goes to their one holder.
    const holder = await passHolderOf(plan)
    if (!holder) refuse('box-office.desk.reserve-for', 'Say who the reservation is for, so it can be sent to them.', { status: 422, fields: { buyer: 'required' } })
    accountId = holder
  }
  const { order } = await writeDeskOrder(unit, sale, plan, at, at + RESERVE_HOLD, { channel: 'phone', accountId })
  return { orderId: order.id, accountId, madeWith, address: input.accountId ? null : input.email ?? null }
}

/** Reserves the basket `prepareDeskReservation` wrote, for the buyer it names, and sends them the reservation. */
export async function reserveForBuyer(unit: UnitView, prepared: DeskReservation): Promise<{ orderId: string, reference: string, state: string, amountDueMinor: number, releaseAt: number | null }> {
  const order = await first<OrderRow>(`${ORDER} WHERE id = ?`, prepared.orderId)
  if (!order) refuse('box-office.order.not-found', 'There is no such order.', { status: 404 })
  const done = await reserveBasket(unit, order, await liveLines(order.id), prepared.accountId, prepared.madeWith, prepared.address)
  return done.state === 'reserved'
    ? { orderId: done.orderId, reference: done.reference, state: done.state, amountDueMinor: done.amountDueMinor, releaseAt: done.releaseAt }
    : { orderId: order.id, reference: order.reference, state: 'confirmed', amountDueMinor: 0, releaseAt: null }
}

export interface AmendInput {
  /** Lines to take off. */
  remove?: string[]
  /** Tickets to add, at the price in force now. */
  add?: BasketLineInput[]
  /** Lines to change to another ticket type, at that type's price when the order was reserved. */
  retype?: { lineId: string, ticketTypeId: string }[]
}

/**
 * Changes a reservation before payment is taken (R-4): tickets off, tickets on, or a ticket's type
 * changed, with the seats and the amount due moved in one batch. Adding takes seats through the
 * ordinary claim, so it is refused when the house is full.
 */
export async function amendReservation(unit: UnitView, orderId: string, input: AmendInput, by: string): Promise<{ orderId: string, totalMinor: number, amountDueMinor: number }> {
  const { order, lines } = await reservation(orderId)
  const at = nowMs()
  const remove = input.remove ?? []
  const retype = input.retype ?? []
  const add = input.add ?? []
  const byId = new Map(lines.map(l => [l.id, l]))
  const touched = [...remove, ...retype.map(r => r.lineId)]
  if (touched.some(id => !byId.has(id)) || new Set(touched).size !== touched.length) refuse(CHANGED.code, 'Those tickets are not on this reservation any more.', { status: 409, remedy: CHANGED.remedy })
  if (!lines.length) refuse(CHANGED.code, CHANGED.reason, { status: 409, remedy: CHANGED.remedy })
  const performanceId = lines[0]!.performance_id
  // A change of type is priced as of when the order was reserved, so a later price rise is not charged
  // for a swap; a booking reserved before its prices existed, such as an imported one, takes today's.
  const reservedAt = (await first<{ reserved_at: number | null }>('SELECT reserved_at FROM box_office_orders WHERE id = ?', order.id))?.reserved_at ?? at
  const priceKey = (p: { bandId: string, ticketTypeId: string }) => `${p.bandId} ${p.ticketTypeId}`
  const prices = new Map((retype.length ? await pricesFor(performanceId, at) : []).map(p => [priceKey(p), p]))
  if (retype.length && reservedAt < at) for (const p of await pricesFor(performanceId, reservedAt)) prices.set(priceKey(p), p)

  // A change to a type with requirements is a desk sale of it: the seller must be able to check by hand.
  const sellable = await sellableTypes()
  if (retype.some(r => sellable.get(r.ticketTypeId)?.kind === 'complimentary' || !sellable.has(r.ticketTypeId)))
    refuse('box-office.price.none', 'That kind of ticket is not sold for this part of the house.', { status: 422 })
  // A ticket that needs its holder named is the booking's buyer's.
  const holder = order.account_id ? await canonicalAccount(order.account_id) : null
  const retyped = retype.length ? await entitle(performanceId, retype.map(r => ({ ticketTypeId: r.ticketTypeId })), sellable, { channel: 'desk', account: holder }) : null
  retyped?.guard(unit)
  const metBy = new Map(retype.map((r, i) => [r.lineId, retyped?.requirements[i] ?? null]))

  // A retyped ticket goes at its new list price, so a promotion's saving on it no longer comes off and its use goes back.
  const savings = await all<{ id: string }>(`SELECT promo_redemption_id AS id FROM box_office_order_lines
    WHERE order_id = ? AND promo_redemption_id IS NOT NULL AND id IN (SELECT value FROM json_each(?))`, order.id, JSON.stringify(retype.map(r => r.lineId)))
  await releaseTicketSavings(unit, order.id, savings.map(r => r.id))
  const kept: { typeId: string, amountMinor: number }[] = []
  for (const l of lines) {
    if (remove.includes(l.id)) continue
    const change = retype.find(r => r.lineId === l.id)
    if (!change) {
      kept.push({ typeId: l.ticket_type_id, amountMinor: l.amount_minor })
      continue
    }
    const price = prices.get(priceKey({ bandId: l.band_id, ticketTypeId: change.ticketTypeId }))
    if (!price) refuse('box-office.price.none', 'That kind of ticket is not sold for this part of the house.', { status: 422 })
    const amountMinor = price.amountMinor
    kept.push({ typeId: change.ticketTypeId, amountMinor })
    const met = metBy.get(l.id) ?? null
    const metBySql = sql`requirement_ref = ${met?.ref ?? null}, requirement_account_id = ${met?.accountId ?? null}, requirement_evidence_id = ${met?.evidence ?? null}` // exact-account: sets the column, reads nothing
    unit.add(sql`UPDATE box_office_order_lines SET ticket_type_id = ${change.ticketTypeId}, price_id = ${price.id}, list_minor = ${amountMinor}, discount_minor = 0, promo_redemption_id = NULL, amount_minor = ${amountMinor}, ${metBySql}, updated_at = ${at}
      WHERE id = ${l.id} AND order_id = ${order.id} AND state = 'live'`).expect(1, CHANGED)
  }
  if (add.length) await sellingAtDesk(performanceId, at)
  const added = add.length ? await pricedLines(performanceId, add, at, { channel: 'desk', account: holder }) : null
  added?.guard(unit)
  const after = [...kept, ...(added?.lines ?? []).map(l => ({ typeId: l.ticketTypeId, amountMinor: l.amountMinor }))]
  if (!after.length) refuse('box-office.desk.nothing-left', 'That would leave nothing on the reservation.', { status: 422, remedy: 'Release the reservation instead.' })
  const cap = await useSetting('box-office.orders.desk-seat-cap') as number
  if (after.length > cap) refuse('box-office.order.too-many', `At most ${cap} tickets in one desk order.`, { status: 422 })
  const companions = new Set((await all<{ id: string }>("SELECT id FROM box_office_ticket_types WHERE kind = 'companion' OR needs_paid_ticket = 1")).map(t => t.id))
  if (after.every(l => companions.has(l.typeId)))
    refuse('box-office.order.companion-alone', 'A companion ticket cannot stay on a booking without the ticket it accompanies.', { status: 422 })

  if (remove.length) {
    const ids = JSON.stringify(remove)
    unit.add(sql`UPDATE box_office_order_lines SET state = 'cancelled', updated_at = ${at}
      WHERE order_id = ${order.id} AND state = 'live' AND id IN (SELECT value FROM json_each(${ids}))`).expect(remove.length, CHANGED)
    unit.add(sql`UPDATE box_office_claims SET state = 'released', released_at = ${at}, release_reason = 'cancelled'
      WHERE state = 'confirmed' AND id IN (SELECT claim_id FROM box_office_order_lines WHERE order_id = ${order.id} AND id IN (SELECT value FROM json_each(${ids})))`).expect(remove.length, CHANGED)
    unit.insertSet(cancellations, [{ orderId: order.id, kind: 'staff', lineIds: ids, feeMinor: 0, by }])
  }
  if (added) {
    const hold = await first<{ id: string }>("SELECT id FROM box_office_holds WHERE order_id = ? AND kind = 'reservation'", order.id)
    if (!hold) refuse(CHANGED.code, CHANGED.reason, { status: 409, remedy: CHANGED.remedy })
    const claimed = (await claimSeats(unit, { holdId: hold.id, requests: add.map(l => ({ poolId: added.pool.get(l.bandId)!.id, quantity: l.quantity })), state: 'confirmed', expiresAt: null })).flat()
    unit.insertSet(orderLines, added.lines.map((l, i) => ({
      orderId: order.id, kind: 'ticket', performanceId, bandId: l.bandId, ticketTypeId: l.ticketTypeId, claimId: claimed[i], priceId: l.priceId, listMinor: l.amountMinor, discountMinor: 0, amountMinor: l.amountMinor, state: 'live',
      requirementRef: l.requirement?.ref ?? null, requirementAccountId: l.requirement?.accountId ?? null, requirementEvidenceId: l.requirement?.evidence ?? null,
    })))
    unit.expect(added.lines.length)
  }
  // Only the fee left to pay is nothing to pay, as when tickets are taken off (owedAfter).
  const owedMinor = after.reduce((sum, l) => sum + l.amountMinor, 0) + await passSalesMinor(order.id)
  const feeMinor = owedMinor ? await feeMinorOf(order.id) : 0
  if (!owedMinor) dropFee(unit, order.id, at)
  const totalMinor = owedMinor + feeMinor
  unit.add(sql`UPDATE box_office_orders SET total_minor = ${totalMinor}, updated_at = ${at} WHERE id = ${order.id} AND state = 'reserved' AND total_minor = ${order.total_minor}`).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['box-office.order', order.id], detail: { totalMinor } })
  return { orderId: order.id, totalMinor, amountDueMinor: totalMinor }
}

/** Confirms a reservation that has come to nothing to pay, such as after a swap to a free ticket, with no payment. */
export async function confirmFreeReservation(unit: UnitView, orderId: string, admit: boolean): Promise<{ orderId: string, reference: string }> {
  const actor = useContext().actor
  const { order, lines } = await reservation(orderId)
  if (order.total_minor !== 0) refuse('box-office.desk.to-pay', 'There is something to pay for this booking.', { status: 409, remedy: 'Take payment for it at the till.' })
  if (!lines.length) refuse(CHANGED.code, CHANGED.reason, { status: 409, remedy: CHANGED.remedy })
  await confirmOrder(unit, order, lines, { from: 'reserved', ...(admit && actor.accountId ? { admitBy: actor.accountId } : {}) })
  return { orderId: order.id, reference: order.reference }
}

/**
 * Splits tickets off a reservation into a reservation of their own, so one of a group can pay for
 * theirs while the rest stay reserved (Matt, 2026-11-17). The new one has its own reference, the
 * same buyer, access note and prices, and the seats go with the tickets in the same batch, so no
 * one else can take them. Both keep at least one ticket, and neither is left with a companion ticket
 * alone. Nothing about money moves: neither is paid yet.
 */
export async function splitReservation(unit: UnitView, orderId: string, lineIds: string[], by: string): Promise<{ orderId: string, reference: string, totalMinor: number, remainingMinor: number }> {
  const { order, lines } = await reservation(orderId)
  const at = nowMs()
  const byId = new Map(lines.map(l => [l.id, l]))
  if (!lineIds.length || lineIds.some(id => !byId.has(id)) || new Set(lineIds).size !== lineIds.length)
    refuse(CHANGED.code, 'Those tickets are not on this reservation any more.', { status: 409, remedy: CHANGED.remedy })
  const moving = lines.filter(l => lineIds.includes(l.id))
  const staying = lines.filter(l => !lineIds.includes(l.id))
  if (!staying.length) refuse('box-office.desk.split-all', 'That is every ticket on the reservation, so there is nothing to split.', { status: 422, remedy: 'Take payment for the whole reservation instead.' })
  const companions = new Set((await all<{ id: string }>("SELECT id FROM box_office_ticket_types WHERE kind = 'companion' OR needs_paid_ticket = 1")).map(t => t.id))
  if ([moving, staying].some(part => part.every(l => companions.has(l.ticket_type_id))))
    refuse('box-office.order.companion-alone', 'A companion ticket cannot stay on a booking without the ticket it accompanies.', { status: 422 })

  const newOrderId = newId('ord')
  const holdId = newId('hold')
  const reference = newReference()
  const movingMinor = moving.reduce((sum, l) => sum + l.amount_minor, 0)
  const remainingMinor = order.total_minor - movingMinor
  const ids = JSON.stringify(lineIds)
  unit.add(sql`INSERT INTO box_office_orders (id, reference, channel, state, account_id, signed_in, access_note, currency, total_minor, expires_at, release_at, keep, reserved_at, split_from_id, created_at, updated_at)
    SELECT ${newOrderId}, ${reference}, channel, 'basket', account_id, 0, access_note, currency, ${movingMinor}, expires_at, release_at, keep, reserved_at, id, ${at}, ${at}
      FROM box_office_orders WHERE id = ${order.id} AND state = 'reserved' AND total_minor = ${order.total_minor}`).expect(1, CHANGED)
  // An order starts as a basket and moves on in the same batch, as every other does.
  unit.add(sql`UPDATE box_office_orders SET state = 'reserved' WHERE id = ${newOrderId} AND state = 'basket'`).expect(1)
  unit.add(sql`INSERT INTO box_office_holds (id, kind, order_id, held_by, created_at, updated_at) VALUES (${holdId}, 'reservation', ${newOrderId}, ${by}, ${at}, ${at})`)
  // A line keeps its order and its claim, so the tickets moving are new lines on the new order, at
  // the same prices, and the old ones are marked moved on as an exchange's are. Their seats are let go
  // and taken again in the same batch, so nobody else can take them in between.
  const found = await all<{ line_id: string, pool_id: string, promo_redemption_id: string | null }>(
    `SELECT l.id AS line_id, c.pool_id, l.promo_redemption_id FROM box_office_order_lines l JOIN box_office_claims c ON c.id = l.claim_id
      WHERE l.order_id = ? AND l.id IN (SELECT value FROM json_each(?))`, order.id, ids)
  const pools = new Map(found.map(r => [r.line_id, r.pool_id]))
  const savingOf = new Map(found.map(r => [r.line_id, r.promo_redemption_id]))
  if (pools.size !== lineIds.length) refuse(CHANGED.code, CHANGED.reason, { status: 409, remedy: CHANGED.remedy })
  unit.add(sql`UPDATE box_office_claims SET state = 'released', released_at = ${at}, release_reason = 'exchanged'
    WHERE state = 'confirmed' AND id IN (SELECT claim_id FROM box_office_order_lines WHERE order_id = ${order.id} AND state = 'live' AND id IN (SELECT value FROM json_each(${ids})))`).expect(lineIds.length, CHANGED)
  unit.add(sql`UPDATE box_office_order_lines SET state = 'exchanged', updated_at = ${at}
    WHERE order_id = ${order.id} AND state = 'live' AND id IN (SELECT value FROM json_each(${ids}))`).expect(lineIds.length, CHANGED)
  const claimed = (await claimSeats(unit, { holdId, requests: lineIds.map(id => ({ poolId: pools.get(id)!, quantity: 1 })), state: 'confirmed', expiresAt: null })).flat()
  // A promotion's use goes with the seat it was given for, counted once.
  const savings = await moveTicketSavings(unit, newOrderId, lineIds.map((id, i) => ({ redemptionId: savingOf.get(id) ?? null, claimId: claimed[i]! })))
  lineIds.forEach((id, i) => {
    const saving = savingOf.get(id) ?? null
    unit.add(sql`INSERT INTO box_office_order_lines (id, order_id, kind, performance_id, band_id, ticket_type_id, claim_id, price_id, list_minor, discount_minor, amount_minor, promo_redemption_id, pass_redemption_id, comp_request_id, requirement_ref, requirement_account_id, requirement_evidence_id, state, created_at, updated_at)
      SELECT ${newId('orl')}, ${newOrderId}, kind, performance_id, band_id, ticket_type_id, ${claimed[i]}, price_id, list_minor, discount_minor, amount_minor, ${saving ? savings.get(saving) ?? saving : null}, pass_redemption_id, comp_request_id, requirement_ref, requirement_account_id, requirement_evidence_id, 'live', ${at}, ${at}
        FROM box_office_order_lines WHERE id = ${id}`).expect(1, CHANGED)
  })
  await carryPassEntries(unit, newOrderId, lineIds.map((lineId, i) => ({ lineId, claimId: claimed[i]! })))
  unit.add(sql`UPDATE box_office_orders SET total_minor = ${remainingMinor}, updated_at = ${at} WHERE id = ${order.id} AND state = 'reserved' AND total_minor = ${order.total_minor}`).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['box-office.order', order.id], detail: { splitTo: newOrderId, tickets: lineIds.length } })
  return { orderId: newOrderId, reference, totalMinor: movingMinor, remainingMinor }
}
