// Gifts recorded by staff (FR-16, rules M4, M6): a cheque, a bank transfer or a gift made elsewhere,
// entered with who gave it, how it came and the day it arrived. It is received at once through
// Payments' money-received service, credits its fund or campaign and is thanked like any other.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import fundsPost from '../../server/api/fundraising/funds/index.post'
import campaignsPost from '../../server/api/fundraising/campaigns/index.post'
import campaignPatch from '../../server/api/fundraising/campaigns/[id]/index.patch'
import donationsGet from '../../server/api/fundraising/donations/index.get'
import donationOptionsGet from '../../server/api/fundraising/donations/options.get'
import donationsPost from '../../server/api/fundraising/donations/index.post'
import recordOptionsGet from '../../server/api/fundraising/donations/record-options.get'
import donationGet from '../../server/api/fundraising/donations/[id]/index.get'
import refundPost from '../../server/api/fundraising/donations/[id]/refund.post'
import handBackPost from '../../server/api/fundraising/donations/[id]/hand-back.post'
import ledgerAgrees from '../../server/contributions/core.health-check/ledger-agrees'
import { postEntries } from '../../../finance/server/ledger'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const HOUR = 3_600_000 // not-policy: a test's hour
const handle = server({
  'POST /api/fundraising/funds': fundsPost,
  'POST /api/fundraising/campaigns': campaignsPost,
  'PATCH /api/fundraising/campaigns/:id': campaignPatch,
  'GET /api/fundraising/donations': donationsGet,
  'POST /api/fundraising/donations': donationsPost,
  'GET /api/fundraising/donations/record-options': recordOptionsGet,
  'GET /api/fundraising/donations/options': donationOptionsGet,
  'GET /api/fundraising/donations/:id': donationGet,
  'POST /api/fundraising/donations/:id/refund': refundPost,
  'POST /api/fundraising/donations/:id/hand-back': handBackPost,
})
const treasurer = person(['fundraising.donation.record', 'fundraising.donation.refund', 'fundraising.fund.manage', 'fundraising.campaign.manage'])
const viewer = person(['fundraising.donation.view'])
type Who = ReturnType<typeof person>

async function req<T = any>(method: string, path: string, body?: unknown, actor: Who = treasurer): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}

const credited = async (fundId: string) => (await rows<{ total: number | null }>(
  "SELECT sum(e.amount_minor) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = 'fundraising.donations' AND a.scope = ?", fundId))[0]!.total ?? 0

const thanks = async () => (await rows<{ n: number }>("SELECT count(*) AS n FROM core_notifications WHERE type_key = 'fundraising.donation-thanks'"))[0]!.n

let general = ''
let roof = ''
const bank = 'ppa_bank'
const record = (body: Record<string, unknown>, actor: Who = treasurer) => req('POST', '/api/fundraising/donations', {
  amountMinor: 5000, howReceived: 'cheque', receivedOn: '2026-11-20', providerAccountId: bank, reference: 'CHQ 000123', name: 'Ada Lovelace', ...body,
}, actor)

beforeAll(async () => {
  setClock(NOV_24)
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_24, NOV_24).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  general = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  roof = (await req('POST', '/api/fundraising/funds', { name: 'Roof appeal', purpose: 'Mending the roof', restricted: true, offered: false })).body.fundId
})

describe('recording a gift (FR-16)', () => {
  it('offers the active funds, the campaigns and the accounts money arrives in', async () => {
    const options = await req('GET', '/api/fundraising/donations/record-options')
    expect(options.status, JSON.stringify(options.body)).toBe(200)
    expect(options.body.funds.map((f: { id: string }) => f.id)).toEqual([general, roof])
    expect(options.body.accounts).toEqual([{ id: bank, label: 'Bank transfer' }])
    expect(options.body.canSearch).toBe(false)
    expect((await req('GET', '/api/fundraising/donations/record-options', undefined, viewer)).status).toBe(403)
  })

  it('receives the gift at once on the day it arrived, credits its fund and posts the bank side', async () => {
    const before = await credited(roof)
    const thanked = await thanks()
    const made = await record({ fundId: roof, email: 'ada@example.org', acknowledgeAs: 'Ada L.' })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const [gift] = await rows<Record<string, unknown>>('SELECT * FROM fundraising_donations WHERE id = ?', made.body.donationId)
    expect(gift).toMatchObject({
      state: 'received', channel: 'recorded', how_received: 'cheque', received_on: '2026-11-20', amount_minor: 5000, fund_id: roof,
      donor_name: 'Ada Lovelace', contact_email: 'ada@example.org', acknowledge_as: 'Ada L.', recorded_by: treasurer.accountId, intent_id: null, part_id: null,
    })
    expect(gift!.reference).toMatch(/^G-\d+$/)
    expect(await credited(roof) - before).toBe(-5000)
    const [bankSide] = await rows<{ total: number }>(
      `SELECT sum(e.amount_minor) AS total FROM finance_entries e JOIN finance_postings p ON p.id = e.posting_id
        WHERE p.source_module = 'payments' AND e.amount_minor > 0 AND p.id IN (SELECT e2.posting_id FROM finance_entries e2 JOIN finance_accounts a ON a.id = e2.account_id WHERE a.scope = ?)`, roof)
    expect(bankSide!.total).toBe(5000)
    expect(await thanks()).toBe(thanked + 1)
  })

  it('lists it among the gifts, says how it came, and offers no refund through the site', async () => {
    const made = await record({ name: 'Charles Babbage', howReceived: 'bank-transfer', reference: 'BACS 77' })
    const list = await req('GET', '/api/fundraising/donations?q=babbage', undefined, viewer)
    expect(list.body.rows).toHaveLength(1)
    expect(list.body.rows[0]).toMatchObject({ channel: 'recorded', fund: 'General fund', amountMinor: 5000 })
    const page = await req('GET', `/api/fundraising/donations/${made.body.donationId}`)
    expect(page.body.donation.howReceived).toBe('bank-transfer')
    const refund = await req('POST', `/api/fundraising/donations/${made.body.donationId}/refund`, { amountMinor: 100 })
    expect(refund.body.code).toBe('fundraising.refund.not-paid-here')
  })

  it('sends a campaign\'s gift to the campaign\'s fund, whatever fund is given', async () => {
    const made = await req('POST', '/api/fundraising/campaigns', {
      slug: 'new-seats', title: 'New seats', summary: 'Seats for the studio.', body: 'Seats.', fundId: roof, productionId: null,
      targetMinor: 50000, offsetMinor: 0, offsetNote: null, opensAt: NOV_24 - HOUR, closesAt: null, listNames: false, listAmounts: 'none',
    })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const campaignId = made.body.campaignId
    expect((await req('PATCH', `/api/fundraising/campaigns/${campaignId}`, { step: 'publish' })).status).toBe(200)
    const gift = await record({ fundId: general, campaignId, name: 'Grace Hopper' })
    expect(gift.status, JSON.stringify(gift.body)).toBe(200)
    const [row] = await rows<{ fund_id: string, campaign_id: string }>('SELECT fund_id, campaign_id FROM fundraising_donations WHERE id = ?', gift.body.donationId)
    expect(row).toEqual({ fund_id: roof, campaign_id: campaignId })
  })

  it('refuses a gift with no donor, a date to come, an account money cannot arrive in, and someone who may only look', async () => {
    expect((await record({ name: undefined })).body.code).toBe('fundraising.record.donor-needed')
    expect((await record({ receivedOn: '2026-11-25' })).body.code).toBe('payments.received.future')
    expect((await record({ providerAccountId: 'ppa_nowhere' })).body.code).toBe('payments.attempt.method-unavailable')
    expect((await record({ accountId: 'acc_nobody', name: undefined })).body.code).toBe('fundraising.record.unknown-account')
    expect((await record({ howReceived: 'card' })).status).toBe(422)
    expect((await record({}, viewer)).status).toBe(403)
    const [left] = await rows<{ n: number }>("SELECT count(*) AS n FROM fundraising_donations WHERE channel = 'recorded' AND state <> 'received'")
    expect(left!.n).toBe(0)
  })

  it('takes an organisation as the donor', async () => {
    const made = await record({ name: undefined, organisation: 'The Lace Trust' })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const page = await req('GET', `/api/fundraising/donations/${made.body.donationId}`)
    expect(page.body.donation.donor).toBe('The Lace Trust')
  })

  it('says on the list whether the viewer may record a gift', async () => {
    expect((await req('GET', '/api/fundraising/donations/options')).body.canRecord).toBe(true)
    expect((await req('GET', '/api/fundraising/donations/options', undefined, viewer)).body.canRecord).toBe(false)
  })
})

describe('handing back a recorded gift', () => {
  const handBack = (id: string, body: Record<string, unknown>, actor: Who = treasurer) =>
    req('POST', `/api/fundraising/donations/${id}/hand-back`, { method: 'bank-transfer', paidOn: '2026-11-24', ...body }, actor)
  const giftOf = async (id: string) => (await rows<{ state: string, refunded_minor: number }>('SELECT state, refunded_minor FROM fundraising_donations WHERE id = ?', id))[0]!

  it('records the money going back the way it came: the fund is debited, the bank credited, and the gift refunded', async () => {
    const id = (await record({ fundId: roof, name: 'Grace Hopper', reference: 'CHQ 000999' })).body.donationId
    const before = await credited(roof)
    expect((await handBack(id, { amountMinor: 5001 })).body.code).toBe('fundraising.refund.too-much')
    expect((await handBack(id, { amountMinor: 2000, paidOn: '2026-12-25' })).body.code).toBe('payments.disbursement.future')
    expect((await handBack(id, { amountMinor: 2000 }, viewer)).status).toBe(403)

    const first = await handBack(id, { amountMinor: 2000, reference: 'BACS back' })
    expect(first.status, JSON.stringify(first.body)).toBe(200)
    expect(await credited(roof) - before).toBe(2000)
    expect(await giftOf(id)).toEqual({ state: 'received', refunded_minor: 2000 })
    const [paid] = await rows<{ method: string, amount_minor: number, owner_module: string, reference: string }>('SELECT method, amount_minor, owner_module, reference FROM payments_disbursements WHERE id = ?', first.body.disbursementId)
    expect(paid).toEqual({ method: 'bank-transfer', amount_minor: 2000, owner_module: 'fundraising', reference: 'BACS back' })

    expect((await handBack(id, { amountMinor: 3000, method: 'cheque' })).status).toBe(200)
    expect(await giftOf(id)).toEqual({ state: 'refunded', refunded_minor: 5000 })
    expect(await credited(roof) - before).toBe(5000)
    expect(await rows("SELECT 1 FROM core_events WHERE name = 'fundraising.donation.refunded' AND payload LIKE ?", `%${id}%`)).toHaveLength(2)
    expect((await handBack(id, { amountMinor: 1 })).body.code).toBe('fundraising.donation.not-received')
  })
})

describe('the Donations accounts against the gifts (R5)', () => {
  it('agree after gifts and hand-backs, and name both figures when they part', async () => {
    expect(await inContext(() => ledgerAgrees.check())).toMatchObject({ state: 'ok' })
    const other = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE module <> 'fundraising' LIMIT 1"))[0]!.id
    await commit(unit => postEntries(unit, { key: 'test:gifts-apart', source: { module: 'finance', type: 'finance.correction', id: 'test' }, kind: 'correction', entries: [{ account: { key: 'fundraising.donations', scope: roof }, amountMinor: -100 }, { account: other, amountMinor: 100 }] }))
    const found = await inContext(() => ledgerAgrees.check())
    expect(found.state).toBe('failing')
    expect(found.sentence).toMatch(/^Donations are £[\d,]+\.\d\d in the ledger but the gifts received come to £[\d,]+\.\d\d\.$/)
    const [ledger, gifts] = [...found.sentence.matchAll(/£([\d,]+\.\d\d)/g)].map(m => Number(m[1]!.replace(/,/g, '')))
    expect(Math.round((ledger! - gifts!) * 100)).toBe(100)
  })
})
