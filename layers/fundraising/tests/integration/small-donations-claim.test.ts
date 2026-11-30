// The small donations top-up in a Gift Aid claim (FR-46, SD4 to SD6, M8): one tax year the claim also
// carries Gift Aid for, within the cap and ten times that year's Gift Aid gifts; submission claims the
// year's small gifts and posts each fund's share; a small gift refunded later comes off the next claim.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { call, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import startPost from '../../server/api/fundraising/claims/index.post'
import oneGet from '../../server/api/fundraising/claims/[id]/index.get'
import stepPost from '../../server/api/fundraising/claims/[id]/step.post'
import submitPost from '../../server/api/fundraising/claims/[id]/submit.post'
import paidPost from '../../server/api/fundraising/claims/[id]/paid.post'
import { nearDeadline } from '../../server/claim-deadline'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/fundraising/claims': startPost,
  'GET /api/fundraising/claims/:id': oneGet,
  'POST /api/fundraising/claims/:id/step': stepPost,
  'POST /api/fundraising/claims/:id/submit': submitPost,
  'POST /api/fundraising/claims/:id/paid': paidPost,
})
const officer = person(['fundraising.claim.prepare'])
const treasurer = person(['fundraising.claim.prepare', 'fundraising.claim.submit'])
const bank = 'ppa_sdsbank'

async function req<T = any>(method: string, path: string, body?: unknown, actor = officer): Promise<{ status: number, body: T }> {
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
const setting = (key: string, value: unknown) => commit(unit => value === null ? changeSetting(unit, key, null, { reset: true, confirm: true }) : changeSetting(unit, key, value, { confirm: true }))

let fund = ''
let building = ''
let declaration = ''
let reference = 3000 // not-policy: a test's first gift reference

async function gift(amountMinor: number, receivedOn: string, o: { sds?: string, giftAid?: boolean, fundId?: string } = {}): Promise<string> {
  const id = newId('gdn')
  reference += 1
  await env.DB.prepare(`INSERT INTO fundraising_donations (id, reference, contact_email, amount_minor, currency, fund_id, channel, state, received_on, gift_aid, gift_aid_reason, declaration_id, sds_status, created_at, updated_at)
    VALUES (?, ?, 'donor@example.org', ?, 'GBP', ?, ?, 'received', ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, `G-${reference}`, amountMinor, o.fundId ?? fund, o.giftAid ? 'online' : 'till', receivedOn, o.giftAid ? 'eligible' : 'none', null, o.giftAid ? declaration : null, o.sds ?? (o.giftAid ? 'none' : 'eligible'), NOV_29, NOV_29).run()
  return id
}
const step = (id: string, name: string, actor = officer) => req('POST', `/api/fundraising/claims/${id}/step`, { step: name }, actor)
const small = async (id: string) => (await req('GET', `/api/fundraising/claims/${id}`)).body.claim.smallDonations
const sds = async (id: string) => (await rows<{ sds_status: string }>('SELECT sds_status FROM fundraising_donations WHERE id = ?', id))[0]!.sds_status
const balance = async (key: string, scope?: string) => (await rows<{ total: number }>(
  "SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = ? AND coalesce(a.scope, '') = ?", key, scope ?? ''))[0]!.total

let claimId = ''
const ids: Record<string, string> = {}

beforeAll(async () => {
  setClock(NOV_29)
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  await setting('core.locale.time-zone', 'Europe/London')
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_29, NOV_29).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  building = newId('gfd')
  await env.DB.prepare("INSERT INTO fundraising_funds (id, name, purpose, restricted, offered, state, is_default, sort, created_at, updated_at) VALUES (?, 'Building', 'The building', 1, 0, 'active', 0, 1, ?, ?)").bind(building, NOV_29, NOV_29).run()
  await setting('fundraising.gift-aid.charity-name', 'New Theatre Trust')
  await setting('fundraising.gift-aid.hmrc-reference', 'AB12345')
  await setting('fundraising.gift-aid.enabled', true)
  await setting('fundraising.small-donations.enabled', true)
  const wording = (await inContext(() => currentPolicyVersion('gift-aid')))!.id
  declaration = newId('gdc')
  await env.DB.prepare("INSERT INTO fundraising_declarations (id, contact_email, title, first_name, last_name, house, postcode, kind, covers_from, made_on, method, wording_version_id, created_at) VALUES (?, 'donor@example.org', 'Dr', 'Ada', 'Lovelace', '12', 'NG7 2RD', 'enduring', '2022-04-06', '2026-09-01', 'online', ?, ?)")
    .bind(declaration, wording, NOV_29).run()
  await gift(5000, '2026-10-01', { giftAid: true })
  ids.a = await gift(2000, '2026-10-05')
  ids.b = await gift(3000, '2026-10-06')
  ids.c = await gift(1000, '2026-10-07', { fundId: building })
  ids.excluded = await gift(5000, '2026-10-08', { sds: 'excluded' })
  ids.afterDay = await gift(1000, '2026-11-25')
  ids.lastYear = await gift(4000, '2025-05-01')
})

describe('FR-46: the small donations top-up', () => {
  it('tops up the one tax year the claim carries Gift Aid for, from its small gifts up to the claim\'s day', async () => {
    const started = await req('POST', '/api/fundraising/claims', { upTo: '2026-11-01' })
    expect(started.status, JSON.stringify(started.body)).toBe(200)
    claimId = started.body.claimId
    expect(await small(claimId)).toEqual({ taxYear: '2026-27', eligibleMinor: 6000, buildings: [], capMinor: 800000, matchingMinor: 50000, earlierMinor: 0, deductedMinor: 0, totalMinor: 6000, topupMinor: 1500 })
  })

  it('applies the annual cap', async () => {
    await setting('fundraising.small-donations.annual-cap', 4000)
    await step(claimId, 'refresh')
    expect(await small(claimId)).toMatchObject({ capMinor: 4000, totalMinor: 4000, topupMinor: 1000 })
    await setting('fundraising.small-donations.annual-cap', null)
    await step(claimId, 'refresh')
  })

  it('refuses to make ready a claim whose small gifts changed, until it is refreshed', async () => {
    ids.late = await gift(1000, '2026-10-20')
    const stale = await step(claimId, 'ready')
    expect([stale.status, stale.body.code]).toEqual([409, 'fundraising.claim.stale'])
    await step(claimId, 'refresh')
    expect(await small(claimId)).toMatchObject({ eligibleMinor: 7000, totalMinor: 7000, topupMinor: 1750 })
    expect((await step(claimId, 'ready')).status).toBe(200)
  })

  it('claims the year\'s small gifts on submission and owes each fund its share (M8)', async () => {
    const submitted = await req('POST', `/api/fundraising/claims/${claimId}/submit`, { hmrcReference: 'HMRC-77', submittedOn: '2026-11-29' }, treasurer)
    expect(submitted.status, JSON.stringify(submitted.body)).toBe(200)
    expect(await Promise.all([ids.a, ids.b, ids.c, ids.late, ids.excluded, ids.afterDay, ids.lastYear].map(id => sds(id!))))
      .toEqual(['claimed', 'claimed', 'claimed', 'claimed', 'excluded', 'eligible', 'eligible'])
    expect([await balance('fundraising.small-donations', fund), await balance('fundraising.small-donations', building)]).toEqual([-1500, -250])
    expect(await balance('fundraising.gift-aid-receivable')).toBe(1250 + 1750)
    const paid = await req('POST', `/api/fundraising/claims/${claimId}/paid`, { paidMinor: 3000, paidOn: '2026-11-29', providerAccountId: bank, reference: 'HMRC GIFT AID' }, treasurer)
    expect(paid.status, JSON.stringify(paid.body)).toBe(200)
    expect(await balance('fundraising.gift-aid-receivable')).toBe(0)
  })

  it('takes a claimed small gift refunded since off the next claim (SD4)', async () => {
    await rows('UPDATE fundraising_donations SET refunded_minor = 1000 WHERE id = ?', ids.c)
    await gift(2000, '2026-11-20', { giftAid: true })
    const next = await req('POST', '/api/fundraising/claims', { upTo: '2026-11-28' })
    expect(await small(next.body.claimId)).toMatchObject({ taxYear: '2026-27', eligibleMinor: 1000, earlierMinor: 7000, deductedMinor: 1000, totalMinor: 0, topupMinor: 0 })
  })

  it('warns when a year\'s small gifts near their two-year deadline (C6)', async () => {
    await gift(500, '2024-10-01')
    await setting('fundraising.gift-aid.deadline-warning', '200d')
    expect(await inContext(() => nearDeadline())).toEqual({ count: 1, deadline: '2027-04-05' })
  })
})
