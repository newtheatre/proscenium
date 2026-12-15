// The booking fee (BO-15; Box office specification, part 7, "fees"): none by default; when the
// theatre sets one it is a line of its own from the first basket, in the total the buyer pays, booking
// fee income once paid, at the desk only if switched on, and given back only when every ticket goes
// and the theatre cancelled the performance or staff refund in full.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { listTerms } from '#modules/core'
import { addAttempt } from '../../../payments/server/answers'
import { recordAnswer } from '../../../payments/server/services'
import { world } from '../../../../tests/fixtures/modules/cardco/server/contributions/payments.provider/cardco'
import { deliver, env, inContext, person, rows, setModule } from '../../../../tests/integration/helpers'
import { cancelLines } from '../../server/cancel'
import { buy, house, NOV_16, ready, req, type House } from './stage'

const manager = person(['box-office.order.cancel', 'box-office.order.refund'])
const order = async (id: string) => (await rows<Record<string, any>>('SELECT * FROM box_office_orders WHERE id = ?', id))[0]!
const fees = (orderId: string) => rows<{ amount_minor: number, state: string }>("SELECT amount_minor, state FROM box_office_order_lines WHERE order_id = ? AND kind = 'booking_fee'", orderId)
const income = async (h: House) => (await rows<{ total: number }>("SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = 'box-office.booking-fee-income' AND e.performance_id = ?", h.performanceId))[0]!.total
let card: string
let reason: string
let guests = 0

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const set = (key: string, value: unknown) => commit(unit => changeSetting(unit.view(), key as any, value as any, { reason: 'test', confirm: true }))

/** A basket paid online by card. */
async function paid(h: House, quantity: number) {
  const made = await buy(h, quantity)
  if (!made.ok) throw new Error(made.code)
  const b = made.basket
  const started = await req('POST', `/api/box-office/baskets/${b.orderId}/checkout`, { expectedTotalMinor: b.totalMinor, email: `fee${++guests}@example.org`, name: 'Paying Guest' }, null, { 'x-basket-token': b.token })
  expect(started.body.state, JSON.stringify(started.body)).toBe('awaiting_payment')
  const attemptId = await commit(async unit => addAttempt(unit.view(), { intentId: started.body.intentId, providerAccountId: card, method: 'card_online', amountMinor: b.totalMinor }).id)
  expect(await inContext(() => recordAnswer(attemptId, { state: 'succeeded', providerRef: `cc_${attemptId}` }, { kind: 'poll' }))).toMatchObject({ settled: true })
  return b
}

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await setModule('cardco', true)
  card = newId('ppa')
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(card, NOV_16, NOV_16).run()
  await set('box-office.reservations.confirm-email', false)
  await set('payments.refunds.self-approve-up-to', 5000)
  reason = (await inContext(() => listTerms('box-office.cancellation-reason'))).find(t => t.slug === 'cannot-attend')!.id
  world.refundAnswer = { state: 'succeeded', providerRef: 're_fee' }
})

describe('the booking fee', () => {
  it('is nothing by default: no line, and the total is the tickets', async () => {
    const h = await house(4)
    const made = await buy(h, 2)
    expect(made).toMatchObject({ ok: true, basket: { totalMinor: 2400 } })
    if (!made.ok) return
    expect(await fees(made.basket.orderId)).toEqual([])
    const view = await req('GET', `/api/box-office/baskets/${made.basket.orderId}`, undefined, null, { 'x-basket-token': made.basket.token })
    expect(view.body).toMatchObject({ totalMinor: 2400, bookingFeeMinor: 0 })
  })

  it('is a line of its own from the first basket, once a booking or for each paid ticket, and income once paid', async () => {
    await set('box-office.fees.booking-fee', 150)
    try {
      const h = await house(6)
      const once = await buy(h, 2)
      expect(once).toMatchObject({ ok: true, basket: { totalMinor: 2550 } })
      if (!once.ok) return
      expect(await fees(once.basket.orderId)).toEqual([{ amount_minor: 150, state: 'live' }])
      const view = await req('GET', `/api/box-office/baskets/${once.basket.orderId}`, undefined, null, { 'x-basket-token': once.basket.token })
      expect(view.body).toMatchObject({ totalMinor: 2550, bookingFeeMinor: 150 })
      // The screen's total without the fee is refused, quoting both.
      const short = await req('POST', `/api/box-office/baskets/${once.basket.orderId}/checkout`, { expectedTotalMinor: 2400, email: 'short@example.org', name: 'Short' }, null, { 'x-basket-token': once.basket.token })
      expect(short.body.code).toBe('box-office.order.total-changed')

      await set('box-office.fees.booking-fee-per', 'ticket')
      const each = await paid(h, 3)
      expect(each.totalMinor).toBe(3600 + 450)
      expect(await income(h)).toBe(-450)
      expect(await order(each.orderId)).toMatchObject({ state: 'confirmed', total_minor: 4050 })
    }
    finally {
      await set('box-office.fees.booking-fee', 0)
      await set('box-office.fees.booking-fee-per', 'order')
    }
  })

  it('is kept when tickets go, and given back only when the theatre cancels or staff refund the whole booking in full', async () => {
    await set('box-office.fees.booking-fee', 200)
    try {
      const h = await house(12)
      // Some tickets going leaves the fee; the last one going by the buyer keeps it.
      const kept = await paid(h, 2)
      const lines = (await rows<{ id: string }>("SELECT id FROM box_office_order_lines WHERE order_id = ? AND kind = 'ticket'", kept.orderId)).map(r => r.id)
      const one = await req('POST', `/api/box-office/orders/${kept.orderId}/cancel`, { reasonTermId: reason, lineIds: [lines[0]], refund: 'full' }, manager)
      expect(one.body, JSON.stringify(one.body)).toMatchObject({ totalMinor: 1400, refund: { amountMinor: 1200 } })
      const rest = await commit(unit => cancelLines(unit.view(), kept.orderId, { refund: 'less-fee', by: null, kind: 'customer' }))
      expect(rest).toMatchObject({ state: 'cancelled', totalMinor: 200, refund: { amountMinor: 1200 } })
      expect(await fees(kept.orderId)).toEqual([{ amount_minor: 200, state: 'live' }])

      // Staff refunding the whole booking in full give the fee back, off booking fee income.
      const full = await paid(h, 1)
      // The screen's figure must include the fee going back (decision 0004).
      const shownTicketOnly = await req('POST', `/api/box-office/orders/${full.orderId}/cancel`, { reasonTermId: reason, refund: 'full', expectedRefundMinor: 1200 }, manager)
      expect(shownTicketOnly.body.code).toBe('box-office.order.refund-changed')
      expect(shownTicketOnly.body.reason).toBe('The refund comes to £14.00, not the £12.00 shown.')
      const back = await req('POST', `/api/box-office/orders/${full.orderId}/cancel`, { reasonTermId: reason, refund: 'full', expectedRefundMinor: 1400 }, manager)
      expect(back.body, JSON.stringify(back.body)).toMatchObject({ state: 'cancelled', totalMinor: 0, refund: { amountMinor: 1400 } })
      expect(await fees(full.orderId)).toEqual([{ amount_minor: 200, state: 'cancelled' }])
      expect(await income(h)).toBe(-400)
      await deliver()
      expect(await income(h)).toBe(-200)

      // The theatre cancelling gives it back, unless switched off.
      const shown = await paid(h, 1)
      expect(await commit(unit => cancelLines(unit.view(), shown.orderId, { refund: 'full', by: null, kind: 'performance' }))).toMatchObject({ totalMinor: 0, refund: { amountMinor: 1400 } })
      await set('box-office.cancellations.refund-fee-on-cancelled-show', false)
      const notBack = await paid(h, 1)
      expect(await commit(unit => cancelLines(unit.view(), notBack.orderId, { refund: 'full', by: null, kind: 'performance' }))).toMatchObject({ totalMinor: 200, refund: { amountMinor: 1200 } })
    }
    finally {
      await set('box-office.fees.booking-fee', 0)
      await set('box-office.cancellations.refund-fee-on-cancelled-show', true)
    }
  })

  it('comes off a reservation let go, and is not charged at the desk unless switched on', async () => {
    await set('box-office.fees.booking-fee', 100)
    await set('box-office.checkout.payment-timing', 'buyer-chooses')
    try {
      const h = await house(6)
      const made = await buy(h, 1)
      if (!made.ok) throw new Error(made.code)
      const reserved = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/reserve`, { expectedTotalMinor: 1300, email: 'reserve-fee@example.org', name: 'Reserver' }, null, { 'x-basket-token': made.basket.token })
      expect(reserved.body.state, JSON.stringify(reserved.body)).toBe('reserved')
      await commit(unit => cancelLines(unit.view(), made.basket.orderId, { refund: 'none', by: null, kind: 'customer' }))
      expect(await order(made.basket.orderId)).toMatchObject({ state: 'cancelled', total_minor: 0 })
      expect(await fees(made.basket.orderId)).toEqual([{ amount_minor: 100, state: 'cancelled' }])

      const seller = person(['box-office.order.sell', 'box-office.order.view', 'payments.session.open'])
      const summary = (input: Record<string, unknown>) => req('POST', '/api/payments/till/summary', { panels: [{ basket: 'box-office', input }] }, seller)
      const sale = { performanceId: h.performanceId, lines: [{ bandId: h.bandId, ticketTypeId: h.fullId, quantity: 2 }] }
      const plain = await summary(sale)
      expect(plain.status, JSON.stringify(plain.body)).toBe(200)
      expect(JSON.stringify(plain.body)).not.toContain('Booking fee')
      await set('box-office.fees.booking-fee-at-desk', true)
      const charged = await summary(sale)
      expect(JSON.stringify(charged.body)).toContain('Booking fee')
    }
    finally {
      await set('box-office.fees.booking-fee', 0)
      await set('box-office.fees.booking-fee-at-desk', false)
      await set('box-office.checkout.payment-timing', 'pay-now')
    }
  })
})
