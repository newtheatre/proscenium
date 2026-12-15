// Small till gifts for the Small Donations Scheme (FR-45, SD2, SD4): a gift at the till of at most the
// limit, paid in cash or contactless, with no declaration covering it, counts. A later declaration
// moves it to Gift Aid unless already claimed; a refund before any claim excludes it.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { attest, openSession } from '../../../payments/server/services'
import { addAttempt, recordAnswer } from '../../../payments/server/answers'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import settlement from '../../server/contributions/payments.settlement/fundraising'
import { refreshDonor } from '../../server/gift-aid'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'

const NOV_29 = Date.UTC(2026, 10, 29, 19) // not-policy: a test's moment
const cash = 'ppa_smallcash'
const reader = 'ppa_smallreader'
const handle = server({ 'POST /api/payments/till/sale': tillSalePost })
const seller = person(['payments.session.open', 'payments.attempt.attest', 'fundraising.donation.take'])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function till(amountMinor: number, email: string | null = null): Promise<string> {
  const response = await call(handle, 'POST', '/api/payments/till/sale', { actor: seller, body: { panels: [{ basket: 'fundraising', input: { amountMinor, fundId: null, email } }] }, headers: { 'idempotency-key': newId('req') } })
  const body = await response.json() as { intentId: string }
  expect(response.status, JSON.stringify(body)).toBe(200)
  return body.intentId
}
const byCash = (intentId: string) => inContext(() => attest({ intentId, providerAccountId: cash, method: 'cash' }), seller)
async function byCard(intentId: string, amountMinor: number, cardEntry?: 'contactless' | 'chip'): Promise<void> {
  const attemptId = await commit(async unit => addAttempt(unit.view(), { intentId, providerAccountId: reader, method: 'card_reader', amountMinor }).id)
  await inContext(() => recordAnswer(attemptId, { state: 'succeeded', ...(cardEntry ? { cardEntry } : {}) }, { kind: 'poll' }))
}
const gift = async (intentId: string) => (await rows<{ id: string, sds_status: string, gift_aid: string, amount_minor: number }>(
  'SELECT id, sds_status, gift_aid, amount_minor FROM fundraising_donations WHERE intent_id = ?', intentId))[0]!
const scheme = (on: boolean) => commit(unit => changeSetting(unit.view(), 'fundraising.small-donations.enabled', on, { confirm: true }))
async function declare(email: string): Promise<void> {
  const wording = (await inContext(() => currentPolicyVersion('gift-aid')))!.id
  await env.DB.prepare("INSERT INTO fundraising_declarations (id, contact_email, title, first_name, last_name, house, postcode, kind, covers_from, made_on, method, wording_version_id, created_at) VALUES (?, ?, 'Dr', 'Ada', 'Lovelace', '12', 'NG7 2RD', 'enduring', '2022-04-06', '2026-11-29', 'online', ?, ?)")
    .bind(newId('gdc'), email, wording, NOV_29).run()
}

beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOV_29, NOV_29).run()
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'Reader', '[\"desk\"]', 'live', 1, ?, ?)").bind(reader, NOV_29, NOV_29).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit.view()))
  await commit(async (unit) => {
    await changeSetting(unit.view(), 'fundraising.gift-aid.charity-name', 'New Theatre Trust', { confirm: true })
    await changeSetting(unit.view(), 'fundraising.gift-aid.hmrc-reference', 'AB12345', { confirm: true })
  })
  await commit(unit => changeSetting(unit.view(), 'fundraising.gift-aid.enabled', true, { confirm: true }))
  await commit(unit => openSession(unit.view(), { accountId: seller.accountId!, pointLabel: 'Foyer', floatMinor: 0 }))
})

describe('FR-45: small till gifts', () => {
  it('count for nothing while the scheme is off', async () => {
    const intentId = await till(500)
    await byCash(intentId)
    expect(await gift(intentId)).toMatchObject({ sds_status: 'none' })
  })

  it('count when at most the limit, in cash or contactless, and not in chip and PIN, an unknown card or over the limit', async () => {
    await scheme(true)
    const cashGift = await till(3000)
    await byCash(cashGift)
    const tapped = await till(1000)
    await byCard(tapped, 1000, 'contactless')
    const chip = await till(1000)
    await byCard(chip, 1000, 'chip')
    const unknown = await till(1000)
    await byCard(unknown, 1000)
    const over = await till(3001)
    await byCash(over)
    expect(await Promise.all([cashGift, tapped, chip, unknown, over].map(async i => (await gift(i)).sds_status)))
      .toEqual(['eligible', 'eligible', 'none', 'none', 'none'])
  })

  it('never count a gift a declaration covers, and move to Gift Aid when a declaration comes later', async () => {
    await declare('covered@example.org')
    const covered = await till(500, 'covered@example.org')
    await byCash(covered)
    expect(await gift(covered)).toMatchObject({ sds_status: 'none', gift_aid: 'eligible' })

    const later = await till(500, 'later@example.org')
    await byCash(later)
    expect(await gift(later)).toMatchObject({ sds_status: 'eligible', gift_aid: 'ineligible' })
    await declare('later@example.org')
    await commit(unit => refreshDonor(unit.view(), { accountId: null, email: 'later@example.org' }))
    expect(await gift(later)).toMatchObject({ sds_status: 'none', gift_aid: 'eligible' })
  })

  it('settles a donor with more gifts than one unit holds statements in one update', async () => {
    const [{ id: fund }] = await rows<{ id: string }>('SELECT id FROM fundraising_funds LIMIT 1')
    const many = 60 // not-policy: more than a unit's statement limit
    for (let n = 0; n < many; n++) {
      await env.DB.prepare(`INSERT INTO fundraising_donations (id, reference, contact_email, amount_minor, currency, fund_id, channel, state, received_on, gift_aid, gift_aid_reason, created_at, updated_at)
        VALUES (?, ?, 'many@example.org', 500, 'GBP', ?, 'online', 'received', '2026-11-01', 'ineligible', 'no-declaration', ?, ?)`).bind(newId('gdn'), `MANY-${n}`, fund, NOV_29, NOV_29).run()
    }
    await declare('many@example.org')
    await commit(unit => refreshDonor(unit.view(), { accountId: null, email: 'many@example.org' }))
    expect(await rows("SELECT DISTINCT gift_aid FROM fundraising_donations WHERE contact_email = 'many@example.org'")).toEqual([{ gift_aid: 'eligible' }])
  })

  it('stay with the scheme once claimed there, whatever declaration comes later', async () => {
    const claimed = await till(500, 'claimed@example.org')
    await byCash(claimed)
    await rows("UPDATE fundraising_donations SET sds_status = 'claimed' WHERE intent_id = ?", claimed)
    await declare('claimed@example.org')
    await commit(unit => refreshDonor(unit.view(), { accountId: null, email: 'claimed@example.org' }))
    expect(await gift(claimed)).toMatchObject({ sds_status: 'claimed', gift_aid: 'ineligible' })
  })

  it('are excluded when refunded before a claim', async () => {
    const intentId = await till(800)
    await byCash(intentId)
    const g = await gift(intentId)
    const part = { id: newId('pip'), intentId, record: g.id, amountMinor: 800, currency: 'GBP' }
    await commit(async unit => settlement.refunded(unit.view(), part, { id: newId('prf'), amountMinor: 300 }))
    expect(await gift(intentId)).toMatchObject({ sds_status: 'excluded' })
  })
})
