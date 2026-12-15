// Gifts at the till (FR-15, D1, D3, D5): the Donation panel adds a gift to the till's payment as its
// own part, alone or beside another panel's; cash taken receives it into its fund, and an email given
// gets the thanks with the Add Gift Aid link. A payment that ends without the money abandons the gift.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { attest, cancelIntent, openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { askRefund, giftFor } from '../../server/corrections'
import { handBack } from '../../server/hand-back'
import defaultFund from '../../server/listeners/default-fund'
import optionsGet from '../../server/api/fundraising/desk/options.get'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import tillSummaryPost from '../../../payments/server/api/payments/till/summary.post'

const NOV_29 = Date.UTC(2026, 10, 29, 19) // not-policy: a test's moment
const cash = 'ppa_tillcash'
const handle = server({
  'GET /api/fundraising/desk/options': optionsGet,
  'POST /api/payments/till/sale': tillSalePost,
  'POST /api/payments/till/summary': tillSummaryPost,
})
const seller = person(['payments.session.open', 'payments.attempt.attest', 'fundraising.donation.take'])
const onlooker = person(['payments.session.open'])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function req<T = any>(method: string, path: string, body?: unknown, actor = seller): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const till = (input: Record<string, unknown>, actor = seller) => req('POST', '/api/payments/till/sale', { panels: [{ basket: 'fundraising', input }] }, actor)
const payCash = (intentId: string) => inContext(() => attest({ intentId, providerAccountId: cash, method: 'cash' }), seller)
const donations = (intentId: string) => rows<{ id: string, state: string, channel: string, amount_minor: number, contact_email: string | null, reference: string | null, gift_aid_reason: string | null }>(
  'SELECT id, state, channel, amount_minor, contact_email, reference, gift_aid_reason FROM fundraising_donations WHERE intent_id = ?', intentId)
const income = async (fundId: string) => (await rows<{ total: number }>(
  "SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = 'fundraising.donations' AND a.scope = ?", fundId))[0]!.total

let fund = ''
beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOV_29, NOV_29).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit.view()))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  await commit(async (unit) => {
    await changeSetting(unit.view(), 'fundraising.gift-aid.charity-name', 'New Theatre Trust', { confirm: true })
    await changeSetting(unit.view(), 'fundraising.gift-aid.hmrc-reference', 'AB12345', { confirm: true })
  })
  await commit(unit => changeSetting(unit.view(), 'fundraising.gift-aid.enabled', true, { confirm: true }))
  for (const who of [seller, onlooker]) await commit(unit => openSession(unit.view(), { accountId: who.accountId!, pointLabel: 'Foyer', floatMinor: 0 }))
})

describe('FR-15: the Donation panel', () => {
  it('offers the amounts and funds to a seller who may take gifts, and to nobody else', async () => {
    const options = await req('GET', '/api/fundraising/desk/options')
    expect(options.body).toMatchObject({ presets: [500, 1000, 2500, 5000], currency: 'GBP', funds: [{ id: fund, isDefault: true }] })
    expect((await req('GET', '/api/fundraising/desk/options', undefined, onlooker)).status).toBe(403)
    expect((await req('POST', '/api/payments/till/summary', { panels: [{ basket: 'fundraising', input: { amountMinor: 500, fundId: null, email: null } }] })).body)
      .toMatchObject({ amountMinor: 500 })
  })

  it('receives a cash gift into its fund and thanks the email given, with the Add Gift Aid link', async () => {
    expect((await till({ amountMinor: 500, fundId: null, email: null }, onlooker)).status).toBe(403)
    expect((await till({ amountMinor: 0, fundId: null, email: null })).body.code).toBe('fundraising.desk.bad-input')
    const before = await income(fund)
    const sale = await till({ amountMinor: 1000, fundId: null, email: 'Donor@Example.org' })
    expect(sale.status, JSON.stringify(sale.body)).toBe(200)
    expect(await donations(sale.body.intentId)).toMatchObject([{ state: 'pending', channel: 'till', amount_minor: 1000, contact_email: 'donor@example.org' }])
    expect(await payCash(sale.body.intentId)).toMatchObject({ settled: true })
    const [gift] = await donations(sale.body.intentId)
    expect(gift).toMatchObject({ state: 'received', reference: expect.stringMatching(/^G-\d+$/), gift_aid_reason: 'no-declaration' })
    expect(await income(fund)).toBe(before - 1000)
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.donation-thanks-add-gift-aid' AND subject_id = ?", gift!.id)).toHaveLength(1)
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.donation' AND record_id = ? AND action = 'create'", gift!.id)).toHaveLength(1)
  })

  it('refunds a till gift through Payments from its part of the sale, and never hands it back (D6)', async () => {
    const treasurer = person(['fundraising.donation.view', 'fundraising.donation.refund'])
    const sale = await till({ amountMinor: 800, fundId: null, email: null })
    await payCash(sale.body.intentId)
    const [gift] = await donations(sale.body.intentId)
    const asked = await commit(async unit => askRefund(unit.view(), treasurer, await giftFor(gift!.id), 300))
    expect(await rows('SELECT r.amount_minor, p.owner_record FROM payments_refunds r JOIN payments_intent_parts p ON p.id = r.part_id WHERE r.id = ?', asked.refundId)).toEqual([{ amount_minor: 300, owner_record: gift!.id }])
    const again = await commit(async unit => askRefund(unit.view(), treasurer, await giftFor(gift!.id), 200))
    expect(again.refundId).toBeTruthy()
    await expect(commit(async unit => handBack(unit.view(), await giftFor(gift!.id), { amountMinor: 100, method: 'cheque', paidOn: '2026-11-29', reference: null } as never)))
      .rejects.toMatchObject({ code: 'fundraising.hand-back.paid-here' })
  })

  it('leaves a gift with no email unthanked, and abandons it when the payment is cancelled', async () => {
    const sale = await till({ amountMinor: 500, fundId: fund, email: null })
    expect(sale.status, JSON.stringify(sale.body)).toBe(200)
    await commit(unit => cancelIntent(unit.view(), sale.body.intentId))
    const [gift] = await donations(sale.body.intentId)
    expect(gift).toMatchObject({ state: 'abandoned', contact_email: null })
    expect(await rows("SELECT 1 FROM core_notifications WHERE subject_id = ? AND type_key LIKE 'fundraising.donation-thanks%'", gift!.id)).toHaveLength(0)
  })

  it('refuses a fund that takes no gifts, more than the largest gift, and a theatre that takes none at the till', async () => {
    expect((await till({ amountMinor: 500, fundId: 'gfd_missing', email: null })).body.code).toBe('fundraising.give.fund-closed')
    expect((await till({ amountMinor: 600000, fundId: null, email: null })).body.code).toBe('fundraising.give.too-large')
    await commit(unit => changeSetting(unit.view(), 'fundraising.desk.enabled', false, { confirm: true }))
    expect((await till({ amountMinor: 500, fundId: null, email: null })).body.code).toBe('fundraising.desk.off')
    expect((await req('GET', '/api/fundraising/desk/options')).body.code).toBe('fundraising.desk.off')
  })
})
