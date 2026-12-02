// Buyers exchanging their own tickets (BO-55; part 4, "Cancelling and exchanging"): BO-54's exchange
// from the booking's link, while exchanges.by-buyer is on and before exchanges.until-before.
import { all, first, nowMs, refuse, useSetting, type UnitView } from '#kit'
import { getPerformance, listPerformances } from '#modules/core'
import { collect, methodsFor, refreshIntent, startAttempt, type StartResult } from '#modules/payments'
import { exchangeLines, exchangeQuote, attachExchange, prepareExchange, type ExchangeTarget } from './exchange'
import { orderFor, type OrderKey } from './order-key'
import { liveLines, type LineRow, type OrderRow } from './orders'
import { offSaleAt, openOnline } from './sales-close'
import { salesOf } from './setup'

export interface BuyerExchangeTerms {
  /** Kept from each paid ticket swapped; nothing for a reservation. */
  feeMinor: number
  /** The last moment to swap. */
  until: number
  /** The other performances of the show the tickets may move to, soonest first. */
  to: { performanceId: string, startsAt: number }[]
}

export interface BuyerExchangeAsk {
  performanceId: string
  /** The tickets to swap; all of them when left out. */
  lineIds?: string[]
}

export interface BuyerExchangeQuote { oldMinor: number, newMinor: number, feeMinor: number, /** Above nothing to pay, below nothing to refund. */ dueMinor: number }

export type BuyerExchanged
  = | { state: 'exchanged', /** The booking's new link, for a booking opened by its old one. */ token: string | null, refundMinor: number, feeMinor: number }
    | { state: 'awaiting_payment', exchangeId: string, amountMinor: number, currency: string, expiresAt: number }

const NOT_OFFERED = { code: 'box-office.exchange.not-offered', reason: 'These tickets cannot be swapped online.', remedy: 'Ask the box office.' }

/** Whether a booking may be swapped online, and to what. Null when it may not. */
export async function buyerExchangeTerms(order: Pick<OrderRow, 'state' | 'sold_by'>, lines: LineRow[]): Promise<BuyerExchangeTerms | null> {
  if (!lines.length || !await useSetting('box-office.exchanges.by-buyer')) return null
  // A reservation is the buyer's to change; what was paid at a till is changed at the desk.
  if (order.state !== 'reserved' && !(order.state === 'confirmed' && order.sold_by === null)) return null
  const before = await useSetting('box-office.exchanges.until-before') as number * 1000 // not-policy: seconds to milliseconds
  const at = nowMs()
  let until = Number.POSITIVE_INFINITY
  const productions = new Set<string>()
  for (const performanceId of new Set(lines.map(l => l.performance_id))) {
    const performance = await getPerformance(performanceId)
    if (performance.state !== 'scheduled') return null
    until = Math.min(until, performance.startsAt - before)
    productions.add(performance.productionId)
  }
  if (until <= at || productions.size !== 1) return null
  const own = new Set(lines.map(l => l.performance_id))
  const to: BuyerExchangeTerms['to'] = []
  for (const performance of await listPerformances({ productionId: [...productions][0]!, state: 'scheduled', from: at })) {
    if (own.has(performance.id) || !await onSaleOnline(performance.id, performance.startsAt, at)) continue
    to.push({ performanceId: performance.id, startsAt: performance.startsAt })
  }
  if (!to.length) return null
  return { feeMinor: order.state === 'confirmed' ? await useSetting('box-office.exchanges.fee') as number : 0, until, to: to.sort((a, b) => a.startsAt - b.startsAt) }
}

async function onSaleOnline(performanceId: string, startsAt: number, at: number): Promise<boolean> {
  const sales = await salesOf(performanceId)
  return !!sales && openOnline(sales, at) && at < await offSaleAt(sales, startsAt)
}

/** The booking, the tickets chosen and where they go, each keeping its seats and ticket type (Matt, pricing review item 7). */
async function asked(key: OrderKey, ask: BuyerExchangeAsk): Promise<{ order: OrderRow, target: ExchangeTarget, terms: BuyerExchangeTerms, count: number }> {
  const order = await orderFor(key)
  if (!order) refuse('box-office.order.not-found', 'This link does not open a booking.', { status: 404 })
  const lines = await liveLines(order.id)
  const terms = await buyerExchangeTerms(order, lines)
  if (!terms) refuse(NOT_OFFERED.code, NOT_OFFERED.reason, { status: 409, remedy: NOT_OFFERED.remedy })
  if (!terms.to.some(p => p.performanceId === ask.performanceId))
    refuse('box-office.exchange.target-closed', 'That performance cannot take bookings online.', { status: 409, remedy: 'Choose another performance.' })
  const chosen = ask.lineIds ? lines.filter(l => ask.lineIds!.includes(l.id)) : lines
  if (!chosen.length || (ask.lineIds && chosen.length !== new Set(ask.lineIds).size))
    refuse('box-office.order.lines-changed', 'Those tickets are not on this booking any more.', { status: 409, remedy: 'Reload to see what is booked.' })
  await assertSwappable(chosen)
  return { order, terms, count: chosen.length, target: { performanceId: ask.performanceId, lines: chosen.map(l => ({ lineId: l.id, bandId: l.band_id, ticketTypeId: l.ticket_type_id })) } }
}

/** A ticket sold only at the desk, or on a requirement such as membership, is swapped by the box office, who can check it again. */
async function assertSwappable(lines: LineRow[]): Promise<void> {
  const rows = await all<{ channel: string, requirement_ref: string | null }>(`SELECT t.channel, l.requirement_ref FROM box_office_order_lines l
    JOIN box_office_ticket_types t ON t.id = l.ticket_type_id WHERE l.id IN (SELECT value FROM json_each(?))`, JSON.stringify(lines.map(l => l.id)))
  if (rows.some(r => r.channel === 'desk' || r.requirement_ref !== null))
    refuse('box-office.exchange.at-desk', 'Some of these tickets can only be swapped by the box office.', { status: 409, remedy: 'Ask the box office, or leave those tickets out.' })
}

async function quoteOf(order: OrderRow, target: ExchangeTarget, terms: BuyerExchangeTerms, count: number): Promise<BuyerExchangeQuote> {
  const { oldMinor, newMinor } = await exchangeQuote(order.id, target)
  const feeMinor = terms.feeMinor * count
  return { oldMinor, newMinor, feeMinor, dueMinor: order.state === 'confirmed' ? newMinor - oldMinor + feeMinor : 0 }
}

/** What a swap would cost or give back, changing nothing. */
export async function buyerExchangeQuote(key: OrderKey, ask: BuyerExchangeAsk): Promise<BuyerExchangeQuote> {
  const { order, target, terms, count } = await asked(key, ask)
  return quoteOf(order, target, terms, count)
}

/**
 * Makes the swap: at once for a reservation, or a paid booking whose swap costs no more; otherwise
 * the new seats are held while the buyer pays the difference online, and the swap is made when it settles.
 */
export async function exchangeFromLink(unit: UnitView, key: OrderKey, ask: BuyerExchangeAsk & { expectedDueMinor: number }): Promise<BuyerExchanged> {
  const { order, target, terms, count } = await asked(key, ask)
  const quote = await quoteOf(order, target, terms, count)
  if (quote.dueMinor !== ask.expectedDueMinor) {
    const money = (minor: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: order.currency }).format(minor / 100) // not-policy: minor units to units
    refuse('box-office.exchange.price-changed', `The swap now comes to ${money(quote.dueMinor)}, not ${money(ask.expectedDueMinor)}.`, { status: 409, remedy: 'Check the new figure and try again.' })
  }
  if (quote.dueMinor <= 0) {
    const made = await exchangeLines(unit, order.id, { ...target, by: null, feeEachMinor: terms.feeMinor })
    unit.audit({ action: 'update', record: ['box-office.order', order.id], detail: { exchanged: count, byBuyer: true, performanceId: target.performanceId } })
    return { state: 'exchanged', token: 'token' in key ? made.token : null, refundMinor: made.refund?.amountMinor ?? 0, feeMinor: made.feeMinor }
  }
  if (!(await methodsFor('online')).length) refuse('box-office.checkout.no-method', 'Online payment is not set up here.', { status: 409, remedy: 'Ask the box office to swap them.' })
  const holdFor = await useSetting('box-office.baskets.pay-within') as number * 1000 // not-policy: seconds to milliseconds
  // Staff never exchange their own booking, so the booking's own account asking marks the buyer's swap.
  const { exchangeId, differenceMinor, expiresAt } = await prepareExchange(unit, order.id, { ...target, expectedDifferenceMinor: quote.dueMinor, feeEachMinor: terms.feeMinor, holdFor }, order.account_id!)
  const { intentId } = await collect(unit, { parts: [{ owner: { module: 'box-office', record: exchangeId }, amountMinor: differenceMinor }], currency: order.currency, expiresAt, accountId: order.account_id })
  attachExchange(unit, exchangeId, intentId)
  unit.audit({ action: 'state', record: ['box-office.order', order.id], detail: { exchangeId, byBuyer: true, to: 'awaiting_payment' } })
  return { state: 'awaiting_payment', exchangeId, amountMinor: differenceMinor, currency: order.currency, expiresAt }
}

interface WaitingExchange { id: string, order_id: string, intent_id: string | null, state: 'awaiting_payment' | 'completed' | 'released' }

async function waitingFor(key: OrderKey, exchangeId: string): Promise<WaitingExchange> {
  const order = await orderFor(key)
  const exchange = order ? await first<WaitingExchange>('SELECT id, order_id, intent_id, state FROM box_office_exchanges WHERE id = ? AND order_id = ?', exchangeId, order.id) : null
  if (!exchange) refuse('box-office.exchange.not-found', 'There is no such swap on this booking.', { status: 404 })
  return exchange
}

/** Starts the online payment for a swap waiting to be paid, for whoever holds the booking's link. */
export async function payExchange(key: OrderKey, exchangeId: string, origin: string): Promise<StartResult> {
  const exchange = await waitingFor(key, exchangeId)
  if (exchange.state !== 'awaiting_payment' || !exchange.intent_id) refuse('box-office.checkout.not-awaiting', 'This swap is not waiting for a payment.', { status: 409 })
  const offers = await methodsFor('online')
  if (!offers.length) refuse('box-office.checkout.no-method', 'Online payment is not set up here.', { status: 409 })
  return startAttempt(exchange.intent_id, { method: offers[0]!.method, providerAccountId: offers[0]!.providerAccountId, origin })
}

/**
 * Asks the provider whether a swap's payment has arrived, and says where the swap stands. Once made,
 * the booking has a new link, so this answers by the swap's id alone and says nothing else.
 */
export async function checkExchange(exchangeId: string): Promise<{ state: WaitingExchange['state'] }> {
  const exchange = await first<WaitingExchange>('SELECT id, order_id, intent_id, state FROM box_office_exchanges WHERE id = ?', exchangeId)
  if (!exchange) refuse('box-office.exchange.not-found', 'There is no such swap.', { status: 404 })
  if (exchange.state === 'awaiting_payment' && exchange.intent_id) await refreshIntent(exchange.intent_id)
  const now = await first<{ state: WaitingExchange['state'] }>('SELECT state FROM box_office_exchanges WHERE id = ?', exchangeId)
  return { state: now!.state }
}
