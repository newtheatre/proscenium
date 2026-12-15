// Extras at online checkout, from Box office's side (FR-14, payments.checkout-extra): with Fundraising
// off, or its gift card off, a basket offers nothing and checkout is exactly as before. With the card on,
// a gift rides in the order's payment, counts in the total the buyer must expect, and is thanked for on
// the basket, the booking's page and the confirmation email. A free basket or a reservation takes none.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, openSpecial, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { recordAnswer } from '../../../payments/server/services'
import { ensureDefaultFund } from '../../../fundraising/server/funds'
import { env, inContext, rows, setModule } from '../../../../tests/integration/helpers'
import { buy, house, NOV_16, ready, req, type House } from './stage'

const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
  await unit.commit()
})
async function basket(h: House, quantity: number) {
  const made = await buy(h, quantity)
  if (!made.ok) throw new Error(`no basket: ${made.code}`)
  return made.basket
}
type Held = Awaited<ReturnType<typeof basket>>
const token = (b: Held) => ({ 'x-basket-token': b.token })
let buyers = 0
const checkout = (b: Held, body: Record<string, unknown>) => req('POST', `/api/box-office/baskets/${b.orderId}/checkout`, { email: `giver${++buyers}@example.org`, name: 'Ada Giver', ...body }, null, token(b))
const offers = async (b: Held) => (await req('GET', `/api/box-office/baskets/${b.orderId}/extras`, undefined, null, token(b))).body.offers
const gift = (amountMinor: number) => [{ extra: 'fundraising', input: { amountMinor } }]
const parts = async (intentId: string) => (await rows<{ owner_module: string, amount_minor: number }>('SELECT owner_module, amount_minor FROM payments_intent_parts WHERE intent_id = ? ORDER BY owner_module', intentId)).map(p => [p.owner_module, p.amount_minor])

async function mail(orderId: string): Promise<Record<string, string>> {
  const [row] = await rows<{ payload: string, sealed_variables: string | null }>("SELECT payload, sealed_variables FROM core_notifications WHERE type_key IN ('box-office.order-confirmed', 'box-office.order-confirmed-guest') AND subject_id = ? ORDER BY created_at DESC, id DESC LIMIT 1", orderId)
  expect(row, 'no confirmation').toBeTruthy()
  const sealed = row!.sealed_variables ? JSON.parse((await inContext(() => openSpecial(row!.sealed_variables)))!) : {}
  return { ...JSON.parse(row!.payload), ...sealed }
}

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await setModule('cardco', true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(newId('ppa'), NOV_16, NOV_16).run()
})

describe('with nothing offered', () => {
  it('offers nothing while Fundraising is off, refuses an extra sent anyway, and checks out as before', async () => {
    const b = await basket(await house(6), 2)
    expect(await offers(b)).toEqual([])
    expect((await checkout(b, { expectedTotalMinor: b.totalMinor + 500, extras: gift(500) })).body).toMatchObject({ code: 'payments.checkout-extra.gone' })
    const started = await checkout(b, { expectedTotalMinor: b.totalMinor })
    expect(started.body).toMatchObject({ state: 'awaiting_payment', amountMinor: b.totalMinor })
    expect(await parts(started.body.intentId)).toEqual([['box-office', b.totalMinor]])
    expect((await req('GET', `/api/box-office/baskets/${b.orderId}`, undefined, null, token(b))).body.extras).toEqual([])
  })

  it('offers nothing while Fundraising is on but its gift card is off', async () => {
    await setModule('fundraising', true)
    await inContext(async () => {
      const unit = createUnit()
      await ensureDefaultFund(unit.view())
      await unit.commit()
    })
    const b = await basket(await house(6), 1)
    expect(await offers(b)).toEqual([])
    expect((await checkout(b, { expectedTotalMinor: b.totalMinor, extras: gift(500) })).body).toMatchObject({ code: 'fundraising.checkout.off' })
  })
})

describe('with the gift card on', () => {
  beforeAll(() => setting('fundraising.checkout.enabled', true))

  it('offers the card, totals the gift, and refuses a checkout that expects the tickets alone', async () => {
    const b = await basket(await house(6), 1)
    expect(await offers(b)).toEqual([{ extra: 'fundraising', label: 'Add a gift to support the theatre', panel: 'FundraisingCheckoutGift', order: 10 }])
    const summary = await req('POST', `/api/box-office/baskets/${b.orderId}/extras/summary`, { extras: gift(500) }, null, token(b))
    expect(summary.body).toEqual({ lines: [{ extra: 'fundraising', label: 'Gift to General fund', amountMinor: 500 }], amountMinor: 500 })
    const stale = await checkout(b, { expectedTotalMinor: b.totalMinor, extras: gift(500) })
    expect(stale.status).toBe(409)
    expect(stale.body).toMatchObject({ code: 'box-office.order.total-changed' })
    // With no gift chosen, the payment is the order's alone.
    const plain = await checkout(b, { expectedTotalMinor: b.totalMinor })
    expect(await parts(plain.body.intentId)).toEqual([['box-office', b.totalMinor]])
  })

  it('takes the gift in the same payment, and thanks the buyer on the basket, the booking and the email', async () => {
    const b = await basket(await house(6), 2)
    const started = await checkout(b, { expectedTotalMinor: b.totalMinor + 500, extras: gift(500) })
    expect(started.status, JSON.stringify(started.body)).toBe(200)
    expect(started.body).toMatchObject({ state: 'awaiting_payment', amountMinor: b.totalMinor + 500 })
    expect(await parts(started.body.intentId)).toEqual([['box-office', b.totalMinor], ['fundraising', 500]])
    const thanks = { label: 'Thank you for your gift to General fund', amountMinor: 500 }
    const held = await req('GET', `/api/box-office/baskets/${b.orderId}`, undefined, null, token(b))
    expect(held.body).toMatchObject({ state: 'awaiting_payment', totalMinor: b.totalMinor, extras: [thanks] })

    const pay = await req('POST', `/api/box-office/baskets/${b.orderId}/pay`, {}, null, token(b))
    expect(pay.status, JSON.stringify(pay.body)).toBe(200)
    await inContext(() => recordAnswer(pay.body.attemptId, { state: 'succeeded', providerRef: `cc_${pay.body.attemptId}` }, { kind: 'poll' }))
    expect((await rows<{ state: string }>('SELECT state FROM box_office_orders WHERE id = ?', b.orderId))[0]!.state).toBe('confirmed')
    expect(await rows('SELECT state, channel, amount_minor FROM fundraising_donations WHERE rode_with = ?', `box-office:${b.orderId}`)).toEqual([{ state: 'received', channel: 'checkout', amount_minor: 500 }])

    const sent = await mail(b.orderId)
    expect(sent.gifts).toBe('Thank you for your gift to General fund: £5.00.')
    expect(sent.paid).toBe(new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format((b.totalMinor + 500) / 100))
    const link = sent.link!.slice(sent.link!.lastIndexOf('/') + 1)
    const booking = await req('GET', '/api/box-office/orders/link', undefined, null, { 'x-order-token': link })
    expect(booking.body).toMatchObject({ state: 'confirmed', totalMinor: b.totalMinor, extras: [thanks] })
  })

  it('offers nothing with a free basket, and takes no gift sent with one', async () => {
    const h = await house(6)
    expect((await req('POST', `/api/box-office/productions/${h.productionId}/prices`, { prices: [{ bandId: h.bandId, ticketTypeId: h.fullId, amountMinor: 0 }] })).status).toBe(200)
    const b = await basket(h, 1)
    expect(await offers(b)).toEqual([])
    const done = await checkout(b, { expectedTotalMinor: 0, extras: gift(500) })
    expect(done.body).toMatchObject({ state: 'confirmed', totalMinor: 0 })
    expect(await rows('SELECT 1 FROM fundraising_donations WHERE rode_with = ?', `box-office:${b.orderId}`)).toEqual([])
    expect((await mail(b.orderId)).gifts).toBe(' ')
  })
})
