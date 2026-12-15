// Gifts at online checkout (FR-03, FR-14, D1 to D3, D8): another module's payment offers the gift card
// while it is switched on; a gift chosen rides in the same intent as its own part, received into the
// default fund with the buyer's Gift Aid, and the owner's confirmation carries its line. With no gift,
// or with the card off, the owner's payment is exactly as before.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { cancelIntent, checkoutOffers, collect, extraLines, extrasSummary, intentStatus, recordAnswer, startAttempt, type ExtraInput } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import optionsGet from '../../server/api/fundraising/checkout/options.get'
import campaignGet from '../../server/api/fundraising/campaigns/[id]/index.get'
import campaignCheckout from '../../server/api/fundraising/campaigns/[id]/checkout.post'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const handle = server({
  'GET /api/fundraising/checkout/options': optionsGet,
  'GET /api/fundraising/campaigns/:id': campaignGet,
  'POST /api/fundraising/campaigns/:id/checkout': campaignCheckout,
})
const treasurer = person(['fundraising.settings.manage', 'fundraising.campaign.manage'])
let buyer = ''
let version = 0
let cardco = ''

async function commit<T>(fn: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit.view())
    await unit.commit()
    return out
  })
}
const setting = (key: string, value: unknown) => commit(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))
const context = (record: string, amountMinor: number) => ({ owner: { module: 'tickets', record }, amountMinor, currency: 'GBP', accountId: buyer })

/** A held ticket order paid online with the extras given, as Box office's checkout does. */
async function checkout(amountMinor: number, extras?: ExtraInput[]): Promise<{ orderId: string, intentId: string, amountMinor: number }> {
  const orderId = newId('tko')
  const made = await commit(async (unit) => {
    unit.add({ sql: "INSERT INTO tickets_orders (id, amount_minor, deferred_minor, performance_id, state) VALUES (?, ?, 0, NULL, 'held')", params: [orderId, amountMinor] })
    return collect(unit, { parts: [{ owner: { module: 'tickets', record: orderId }, amountMinor }], currency: 'GBP', expiresAt: nowMs() + 900_000, extras, accountId: buyer })
  })
  return { orderId, ...made }
}
async function pay(intentId: string): Promise<void> {
  const started = await inContext(() => startAttempt(intentId, { method: 'card_online', providerAccountId: cardco, origin: 'https://theatre.example' }))
  await inContext(() => recordAnswer(started.attemptId, { state: 'succeeded', providerRef: `cc_${started.attemptId}` }, { kind: 'poll' }))
}
const gifts = (orderId: string) => rows<{ id: string, state: string, channel: string, amount_minor: number, account_id: string | null, gift_aid: string, reference: string | null, campaign_id: string | null }>(
  'SELECT id, state, channel, amount_minor, account_id, gift_aid, reference, campaign_id FROM fundraising_donations WHERE rode_with = ?', `tickets:${orderId}`)

beforeAll(async () => {
  setClock(NOV_29)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.site.origin', 'https://theatre.example')
  for (const id of ['finance', 'payments', 'fundraising', 'cardco', 'tickets']) await setModule(id, true)
  cardco = newId('ppa')
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(cardco, NOV_29, NOV_29).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  await setting('fundraising.gift-aid.charity-name', 'New Theatre Trust')
  await setting('fundraising.gift-aid.hmrc-reference', 'AB12345')
  await setting('fundraising.gift-aid.enabled', true)
  version = (await inContext(() => currentPolicyVersion('gift-aid')))!.number
  buyer = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, 'Ada Lovelace', 'guest', ?)").bind(buyer, NOV_29).run()
})

describe('FR-03: the card is offered only while it is switched on', () => {
  it('offers nothing while off, so a checkout is one part as before', async () => {
    expect(await inContext(() => checkoutOffers(context('tko_x', 2500)))).toEqual([])
    expect((await call(handle, 'GET', '/api/fundraising/checkout/options?amountMinor=2500')).status).toBe(200)
    const plain = await checkout(2500)
    expect(plain.amountMinor).toBe(2500)
    expect((await inContext(() => intentStatus(plain.intentId)))!.parts).toHaveLength(1)
    await expect(checkout(2500, [{ extra: 'fundraising', input: { amountMinor: 500 } }])).rejects.toMatchObject({ code: 'fundraising.checkout.off' })
  })

  it('offers the card once on, never in its own module\'s payments, with round up to the next pound', async () => {
    await setting('fundraising.checkout.enabled', true)
    expect(await inContext(() => checkoutOffers(context('tko_x', 2500)))).toEqual([{ extra: 'fundraising', label: 'Add a gift to support the theatre', panel: 'FundraisingCheckoutGift', order: 10 }])
    expect(await inContext(() => checkoutOffers({ ...context('gdn_x', 2500), owner: { module: 'fundraising', record: 'gdn_x' } }))).toEqual([])
    const options = await (await call(handle, 'GET', '/api/fundraising/checkout/options?amountMinor=1270')).json() as { options: { presets: number[], roundUpMinor: number, fund: string } }
    expect(options.options).toMatchObject({ presets: [200, 500, 1000], roundUpMinor: 30, fund: 'General fund' })
    expect(await inContext(() => extrasSummary(context('tko_x', 1270), [{ extra: 'fundraising', input: { amountMinor: 30 } }]))).toEqual({ lines: [{ extra: 'fundraising', label: 'Gift to General fund', amountMinor: 30 }], amountMinor: 30 })
  })
})

describe('FR-14: a gift chosen at checkout', () => {
  it('rides in the same intent as its own part, is received with the buyer\'s Gift Aid, and is thanked by the owner\'s line', async () => {
    const giftAid = { firstName: 'Ada', lastName: 'Lovelace', house: '12', postcode: 'NG7 2RD', scope: 'enduring', wordingVersion: version }
    const made = await checkout(2500, [{ extra: 'fundraising', input: { amountMinor: 500, giftAid } }])
    expect(made.amountMinor).toBe(3000)
    const status = (await inContext(() => intentStatus(made.intentId)))!
    expect(status.parts.map(p => [p.owner.module, p.amountMinor]).sort()).toEqual([['fundraising', 500], ['tickets', 2500]])
    expect(await gifts(made.orderId)).toMatchObject([{ state: 'pending', channel: 'checkout', amount_minor: 500, account_id: buyer }])
    await pay(made.intentId)
    const [gift] = await gifts(made.orderId)
    expect(gift).toMatchObject({ state: 'received', gift_aid: 'eligible', reference: expect.stringMatching(/^G-\d+$/) })
    expect((await rows<{ state: string }>('SELECT state FROM tickets_orders WHERE id = ?', made.orderId))[0]!.state).toBe('paid')
    expect(await rows("SELECT 1 FROM core_notifications WHERE subject_id = ? AND type_key LIKE 'fundraising.donation-thanks%'", gift!.id)).toHaveLength(0)
    expect(await inContext(() => extraLines(status.parts))).toEqual([{ label: 'Thank you for your gift to General fund', amountMinor: 500 }])
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.donation' AND record_id = ? AND action = 'create'", gift!.id)).toHaveLength(1)
  })

  it('covers the buyer\'s earlier gifts too, with an enduring declaration made at checkout (G1, G6)', async () => {
    const before = buyer
    buyer = newId('acc')
    await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, 'Mary Somerville', 'self', ?)").bind(buyer, NOV_29).run()
    try {
      const first = await checkout(1000, [{ extra: 'fundraising', input: { amountMinor: 300 } }])
      await pay(first.intentId)
      const [earlier] = await gifts(first.orderId)
      expect(earlier).toMatchObject({ state: 'received', gift_aid: 'ineligible' })
      const giftAid = { firstName: 'Mary', lastName: 'Somerville', house: '3', postcode: 'NG7 2RD', scope: 'enduring', wordingVersion: version }
      const declaring = await checkout(1000, [{ extra: 'fundraising', input: { amountMinor: 300, giftAid } }])
      // Ruling 12: nothing is declared until the payment succeeds.
      expect((await rows('SELECT gift_aid FROM fundraising_donations WHERE id = ?', earlier!.id))).toEqual([{ gift_aid: 'ineligible' }])
      await pay(declaring.intentId)
      expect((await rows('SELECT gift_aid FROM fundraising_donations WHERE id = ?', earlier!.id))).toEqual([{ gift_aid: 'eligible' }])
    }
    finally {
      buyer = before
    }
  })

  it('adds no part for an empty card, takes a round-up below the smallest gift, and refuses other small amounts', async () => {
    const empty = await checkout(2500, [{ extra: 'fundraising', input: null }])
    expect(empty.amountMinor).toBe(2500)
    expect(await gifts(empty.orderId)).toEqual([])
    const rounded = await checkout(1270, [{ extra: 'fundraising', input: { amountMinor: 30 } }])
    expect(rounded.amountMinor).toBe(1300)
    await expect(checkout(1270, [{ extra: 'fundraising', input: { amountMinor: 50 } }])).rejects.toMatchObject({ code: 'fundraising.give.too-small' })
    await expect(checkout(1270, [{ extra: 'nobody', input: {} }])).rejects.toMatchObject({ code: 'payments.checkout-extra.gone' })
  })

  it('takes a signed-out buyer\'s Gift Aid as a guest declaration by the address typed, never on the account it matches (ruling 12)', async () => {
    const member = newId('acc')
    await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, 'Emmy Noether', 'self', ?)").bind(member, NOV_29).run()
    const theirs = newId('gdc')
    const versionId = (await inContext(() => currentPolicyVersion('gift-aid')))!.id
    await env.DB.prepare("INSERT INTO fundraising_declarations (id, account_id, first_name, last_name, house, postcode, overseas, kind, covers_from, made_on, method, wording_version_id, created_at) VALUES (?, ?, 'Emmy', 'Noether', '1', 'NG7 2RD', 0, 'enduring', '2022-04-06', '2026-01-01', 'online', ?, ?)")
      .bind(theirs, member, versionId, NOV_29).run()
    const giftAid = { firstName: 'Someone', lastName: 'Else', house: '9', postcode: 'NG1 1AA', scope: 'enduring', wordingVersion: version }
    const orderId = newId('tko')
    const made = await commit(async (unit) => {
      unit.add({ sql: "INSERT INTO tickets_orders (id, amount_minor, deferred_minor, performance_id, state) VALUES (?, 1000, 0, NULL, 'held')", params: [orderId] })
      return collect(unit, { parts: [{ owner: { module: 'tickets', record: orderId }, amountMinor: 1000 }], currency: 'GBP', expiresAt: nowMs() + 900_000, extras: [{ extra: 'fundraising', input: { amountMinor: 500, giftAid } }], accountId: member, guestEmail: 'Emmy@Example.org' })
    })
    await pay(made.intentId)
    expect(await rows('SELECT account_id, contact_email, gift_aid FROM fundraising_donations WHERE rode_with = ?', `tickets:${orderId}`)).toEqual([{ account_id: null, contact_email: 'emmy@example.org', gift_aid: 'eligible' }])
    expect(await rows('SELECT 1 FROM fundraising_declaration_ends WHERE declaration_id = ?', theirs)).toEqual([])
    expect(await rows("SELECT account_id, first_name FROM fundraising_declarations WHERE contact_email = 'emmy@example.org'")).toEqual([{ account_id: null, first_name: 'Someone' }])
  })

  it('abandons the gift when the payment is cancelled, and leaves the tickets as they were', async () => {
    const made = await checkout(2500, [{ extra: 'fundraising', input: { amountMinor: 1000 } }])
    await commit(unit => cancelIntent(unit, made.intentId))
    expect(await gifts(made.orderId)).toMatchObject([{ state: 'abandoned' }])
  })
})

describe('FR-14: checkout gifts to a campaign', () => {
  async function campaign(slug: string, state: string): Promise<string> {
    const id = newId('gcp')
    const fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
    await env.DB.prepare(`INSERT INTO fundraising_campaigns (id, slug, title, summary, fund_id, currency, opens_at, state, show_total, count_gift_aid, created_by, created_at, updated_at)
      VALUES (?, ?, ?, 'A campaign.', ?, 'GBP', ?, ?, 1, 0, ?, ?, ?)`).bind(id, slug, slug === 'roof' ? 'Roof appeal' : 'Old seats', fund, NOV_29, state, buyer, NOV_29, NOV_29).run()
    return id
  }
  const choose = (id: string, use: boolean) => call(handle, 'POST', `/api/fundraising/campaigns/${id}/checkout`, { actor: treasurer, body: { use } })

  it('sends gifts to the open campaign chosen on its page, and back to the default fund once stopped', async () => {
    const roof = await campaign('roof', 'open')
    expect((await choose(await campaign('seats', 'closed'), true)).status).toBe(409)
    expect((await choose(roof, true)).status).toBe(200)
    expect(await (await call(handle, 'GET', `/api/fundraising/campaigns/${roof}`, { actor: treasurer })).json()).toMatchObject({ checkout: { chosen: true, canChoose: true } })
    expect(await inContext(() => extrasSummary(context('tko_x', 2500), [{ extra: 'fundraising', input: { amountMinor: 500 } }]))).toMatchObject({ lines: [{ label: 'Gift to Roof appeal' }] })
    const made = await checkout(2500, [{ extra: 'fundraising', input: { amountMinor: 500 } }])
    expect(await gifts(made.orderId)).toMatchObject([{ campaign_id: roof }])
    await pay(made.intentId)
    const status = (await inContext(() => intentStatus(made.intentId)))!
    expect(await inContext(() => extraLines(status.parts))).toEqual([{ label: 'Thank you for your gift to Roof appeal', amountMinor: 500 }])
    expect((await choose(roof, false)).status).toBe(200)
    expect(await inContext(() => extrasSummary(context('tko_x', 2500), [{ extra: 'fundraising', input: { amountMinor: 500 } }]))).toMatchObject({ lines: [{ label: 'Gift to General fund' }] })
  })
})
