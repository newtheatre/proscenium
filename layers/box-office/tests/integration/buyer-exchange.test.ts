// Buyers swapping their own tickets (BO-55, test plan buyer-exchange-charges-the-stated-fee): offered
// only while the theatre allows it and before the cut-off; a cheaper swap refunds the difference less
// the fee, a dearer one is paid online and made when it settles, and the original seats stay when the
// new ones cannot be had.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, openSpecial, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { addAttempt } from '../../../payments/server/answers'
import { cancelIntent, recordAnswer } from '../../../payments/server/services'
import { world } from '../../../../tests/fixtures/modules/cardco/server/contributions/payments.provider/cardco'
import { deliver, env, inContext, rows, setModule } from '../../../../tests/integration/helpers'
import { buy, house, NOV_16, ready, req, type House } from './stage'

const DEFERRED = 'box-office.deferred-ticket-income'
const FEES = 'box-office.booking-fee-income'
const balance = async (key: string, performanceId: string) => (await rows<{ total: number }>('SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = ? AND e.performance_id = ?', key, performanceId))[0]!.total
const claimed = async (h: House) => (await rows<{ claimed: number }>('SELECT claimed FROM box_office_pools WHERE performance_id = ?', h.performanceId))[0]!.claimed
let card: string
let guests = 0

function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}

async function set(key: string, value: unknown) {
  await commit(unit => changeSetting(unit.view(), key, value, { reason: 'test', confirm: true }))
}

/** The link token in the newest message of a type about an order. */
async function linkSent(orderId: string, type: string): Promise<string> {
  const found = await rows<{ sealed_variables: string }>('SELECT sealed_variables FROM core_notifications WHERE type_key IN (?, ? || \'-guest\') AND subject_id = ? ORDER BY created_at DESC, id DESC', type, type, orderId)
  const link = JSON.parse((await inContext(() => openSpecial(found[0]!.sealed_variables)))!).link as string
  return link.slice(link.lastIndexOf('/') + 1)
}

async function pay(intentId: string, amountMinor: number) {
  const attemptId = await commit(async unit => addAttempt(unit.view(), { intentId, providerAccountId: card, method: 'card_online', amountMinor }).id)
  return inContext(() => recordAnswer(attemptId, { state: 'succeeded', providerRef: `cc_${attemptId}` }, { kind: 'poll' }))
}

/** A booking paid online by card, opened by the link in its confirmation. */
async function paid(h: House, quantity: number): Promise<{ orderId: string, token: string }> {
  const made = await buy(h, quantity)
  if (!made.ok) throw new Error(made.code)
  const b = made.basket
  const started = await req('POST', `/api/box-office/baskets/${b.orderId}/checkout`, { expectedTotalMinor: b.totalMinor, email: `swap${++guests}@example.org`, name: 'Swapping Guest' }, null, { 'x-basket-token': b.token })
  expect(started.body.state, JSON.stringify(started.body)).toBe('awaiting_payment')
  expect(await pay(started.body.intentId, b.totalMinor)).toMatchObject({ settled: true })
  return { orderId: b.orderId, token: await linkSent(b.orderId, 'box-office.order-confirmed') }
}

const link = (token: string) => ({ 'x-order-token': token })
const view = (token: string) => req('GET', '/api/box-office/orders/link', undefined, null, link(token))
const swap = (token: string, body: Record<string, unknown>) => req('POST', '/api/box-office/orders/link/exchange', body, null, link(token))

/** Another performance of the same show at its own price. */
async function another(from: House, capacity: number, priceMinor?: number): Promise<House> {
  const to = await house(capacity, { of: from })
  if (priceMinor !== undefined) {
    const priced = await req('POST', `/api/box-office/productions/${from.productionId}/prices`, { prices: [{ bandId: from.bandId, ticketTypeId: from.fullId, performanceId: to.performanceId, amountMinor: priceMinor }] })
    expect(priced.status, JSON.stringify(priced.body)).toBe(200)
  }
  return to
}

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await setModule('cardco', true)
  card = newId('ppa')
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(card, NOV_16, NOV_16).run()
  await set('box-office.reservations.confirm-email', false)
  await set('box-office.checkout.payment-timing', 'buyer-chooses')
  world.refundAnswer = { state: 'succeeded', providerRef: 're_swap' }
})

describe('a buyer swapping their own tickets (BO-55)', () => {
  it('is not offered while the theatre has it off, and is refused if asked', async () => {
    await set('box-office.exchanges.by-buyer', false)
    const from = await house(5)
    const to = await another(from, 5)
    const o = await paid(from, 1)
    expect((await view(o.token)).body.buyerExchange).toBeNull()
    expect((await swap(o.token, { performanceId: to.performanceId, preview: true })).body).toMatchObject({ code: 'box-office.exchange.not-offered' })
  })

  it('offers the other performances on sale, and moves the tickets at the same price with a new link', async () => {
    await set('box-office.exchanges.by-buyer', true)
    await set('box-office.exchanges.fee', 0)
    const from = await house(5)
    const to = await another(from, 5)
    const o = await paid(from, 2)
    const terms = (await view(o.token)).body.buyerExchange
    expect(terms.to.map((p: { performanceId: string }) => p.performanceId)).toEqual([to.performanceId])
    expect(terms.feeMinor).toBe(0)

    expect((await swap(o.token, { performanceId: to.performanceId, preview: true })).body).toEqual({ oldMinor: 2400, newMinor: 2400, feeMinor: 0, dueMinor: 0 })
    const done = await swap(o.token, { performanceId: to.performanceId, expectedDueMinor: 0 })
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(done.body).toMatchObject({ state: 'exchanged', refundMinor: 0, feeMinor: 0 })
    expect(await claimed(from)).toBe(0)
    expect(await claimed(to)).toBe(2)
    expect((await view(o.token)).status).toBe(404)
    const now = await view(done.body.token)
    expect(now.body.lines.every((l: { performanceId: string }) => l.performanceId === to.performanceId)).toBe(true)
    expect(await balance(DEFERRED, to.performanceId)).toBe(-2400)
    // Who swapped is the buyer, named by nobody.
    expect(await rows('SELECT kind, "by" FROM box_office_cancellations WHERE order_id = ?', o.orderId)).toEqual([{ kind: 'exchange', by: null }])
  })

  it('refunds a cheaper swap less the fee, and keeps the fee as income', async () => {
    await set('box-office.exchanges.fee', 150)
    const from = await house(5)
    const to = await another(from, 5, 1000)
    const o = await paid(from, 2)
    expect((await view(o.token)).body.buyerExchange.feeMinor).toBe(150)
    const quote = await swap(o.token, { performanceId: to.performanceId, preview: true })
    expect(quote.body).toEqual({ oldMinor: 2400, newMinor: 2000, feeMinor: 300, dueMinor: -100 })
    expect((await swap(o.token, { performanceId: to.performanceId, expectedDueMinor: -400 })).body).toMatchObject({ code: 'box-office.exchange.price-changed' })

    const done = await swap(o.token, { performanceId: to.performanceId, expectedDueMinor: -100 })
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(done.body).toMatchObject({ state: 'exchanged', refundMinor: 100, feeMinor: 300 })
    await deliver()
    expect(await balance(DEFERRED, from.performanceId)).toBe(0)
    expect(await balance(DEFERRED, to.performanceId)).toBe(-2000)
    expect(await balance(FEES, from.performanceId)).toBe(-300)
    expect((await rows<{ fee_minor: number }>("SELECT fee_minor FROM box_office_cancellations WHERE order_id = ? AND kind = 'exchange'", o.orderId))[0]!.fee_minor).toBe(300)
  })

  it('holds the new seats while a dearer swap is paid online, then makes it; a payment that ends changes nothing', async () => {
    await set('box-office.exchanges.fee', 100)
    const from = await house(5)
    const to = await another(from, 5, 1500)
    const o = await paid(from, 2)
    expect((await swap(o.token, { performanceId: to.performanceId, preview: true })).body).toEqual({ oldMinor: 2400, newMinor: 3000, feeMinor: 200, dueMinor: 800 })

    const first = await swap(o.token, { performanceId: to.performanceId, expectedDueMinor: 800 })
    expect(first.status, JSON.stringify(first.body)).toBe(200)
    expect(first.body).toMatchObject({ state: 'awaiting_payment', amountMinor: 800 })
    expect(await claimed(to)).toBe(2)
    const intent = (await rows<{ intent_id: string }>('SELECT intent_id FROM box_office_exchanges WHERE id = ?', first.body.exchangeId))[0]!.intent_id
    await commit(unit => cancelIntent(unit.view(), intent))
    expect(await claimed(to)).toBe(0)
    expect((await req('POST', '/api/box-office/orders/link/exchange/check', { exchangeId: first.body.exchangeId }, null)).body).toEqual({ state: 'released' })
    expect((await view(o.token)).status).toBe(200)

    const second = await swap(o.token, { performanceId: to.performanceId, expectedDueMinor: 800 })
    expect(second.body.state).toBe('awaiting_payment')
    const intentId = (await rows<{ intent_id: string }>('SELECT intent_id FROM box_office_exchanges WHERE id = ?', second.body.exchangeId))[0]!.intent_id
    expect(await pay(intentId, 800)).toMatchObject({ settled: true })
    expect((await req('POST', '/api/box-office/orders/link/exchange/check', { exchangeId: second.body.exchangeId }, null)).body).toEqual({ state: 'completed' })
    expect(await claimed(from)).toBe(0)
    expect(await claimed(to)).toBe(2)
    expect(await balance(DEFERRED, from.performanceId)).toBe(0)
    expect(await balance(DEFERRED, to.performanceId)).toBe(-3000)
    expect(await balance(FEES, to.performanceId)).toBe(-200)
    expect(await rows("SELECT \"by\", fee_minor FROM box_office_cancellations WHERE order_id = ? AND kind = 'exchange'", o.orderId)).toEqual([{ by: null, fee_minor: 200 }])
    const fresh = await linkSent(o.orderId, 'box-office.order-exchanged')
    expect((await view(fresh)).body.lines.every((l: { performanceId: string }) => l.performanceId === to.performanceId)).toBe(true)
  })

  it('keeps the original seats when the new performance cannot seat them', async () => {
    await set('box-office.exchanges.fee', 0)
    const from = await house(5)
    const to = await another(from, 1)
    const o = await paid(from, 2)
    const done = await swap(o.token, { performanceId: to.performanceId, expectedDueMinor: 0 })
    expect(done.status).toBe(409)
    expect(await claimed(from)).toBe(2)
    expect(await claimed(to)).toBe(0)
    expect((await view(o.token)).status).toBe(200)
  })

  it('swaps a reservation free, changing what is owed at the box office', async () => {
    await set('box-office.exchanges.fee', 150)
    const from = await house(5)
    const to = await another(from, 5, 1000)
    const made = await buy(from, 2)
    if (!made.ok) throw new Error(made.code)
    const reserved = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/reserve`, { expectedTotalMinor: 2400, email: `swap${++guests}@example.org`, name: 'Reserving Guest' }, null, { 'x-basket-token': made.basket.token })
    expect(reserved.status, JSON.stringify(reserved.body)).toBe(200)
    const token = await linkSent(made.basket.orderId, 'box-office.order-reserved')
    expect((await view(token)).body.buyerExchange.feeMinor).toBe(0)
    expect((await swap(token, { performanceId: to.performanceId, preview: true })).body).toEqual({ oldMinor: 2400, newMinor: 2000, feeMinor: 0, dueMinor: 0 })
    const done = await swap(token, { performanceId: to.performanceId, expectedDueMinor: 0 })
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect((await view(done.body.token)).body).toMatchObject({ state: 'reserved', amountDueMinor: 2000 })
  })

  it('stops at the cut-off', async () => {
    const from = await house(5, { startsAt: NOV_16 + 3 * 3600_000 })
    const to = await another(from, 5)
    const o = await paid(from, 1)
    expect((await view(o.token)).body.buyerExchange).toBeNull()
    expect((await swap(o.token, { performanceId: to.performanceId, expectedDueMinor: 0 })).body).toMatchObject({ code: 'box-office.exchange.not-offered' })
  })
})
