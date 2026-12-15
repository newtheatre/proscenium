// Putting gifts right and campaigns for shows (FR-18, FR-19, T3; rules D6, D7, part 5): a refund is
// asked of Payments for the gift's own part; a correction moves a gift and its money between funds
// or into a campaign, with a confirmation to leave a restricted fund, and never on one's own gift;
// a production lists its campaigns, and cancelling it closes them and tells their makers.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { recordAnswer } from '../../../payments/server/services'
import { call, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import productionCancelled from '../../server/listeners/production-cancelled'
import fundsPost from '../../server/api/fundraising/funds/index.post'
import campaignsPost from '../../server/api/fundraising/campaigns/index.post'
import campaignPatch from '../../server/api/fundraising/campaigns/[id]/index.patch'
import productionCampaignsGet from '../../server/api/fundraising/productions/[id]/campaigns.get'
import givePost from '../../server/api/fundraising/give/index.post'
import payPost from '../../server/api/fundraising/give/[token]/pay.post'
import donationGet from '../../server/api/fundraising/donations/[id]/index.get'
import refundPost from '../../server/api/fundraising/donations/[id]/refund.post'
import correctPost from '../../server/api/fundraising/donations/[id]/correct.post'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const DAY = 86_400_000 // not-policy: a test's day
const handle = server({
  'POST /api/fundraising/funds': fundsPost,
  'POST /api/fundraising/campaigns': campaignsPost,
  'PATCH /api/fundraising/campaigns/:id': campaignPatch,
  'GET /api/fundraising/productions/:id/campaigns': productionCampaignsGet,
  'POST /api/fundraising/give': givePost,
  'POST /api/fundraising/give/:token/pay': payPost,
  'GET /api/fundraising/donations/:id': donationGet,
  'POST /api/fundraising/donations/:id/refund': refundPost,
  'POST /api/fundraising/donations/:id/correct': correctPost,
})
const treasurer = person(['fundraising.donation.view', 'fundraising.donation.refund', 'fundraising.donation.correct', 'fundraising.fund.manage', 'fundraising.campaign.manage'])
type Who = ReturnType<typeof person> | null

async function req<T = any>(method: string, path: string, body?: unknown, actor: Who = treasurer): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor: actor ?? undefined, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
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

async function give(body: Record<string, unknown>, actor: Who = null) {
  const started = await req('POST', '/api/fundraising/give', { ...(actor ? {} : { email: 'donor@example.org' }), ...body }, actor)
  expect(started.status, JSON.stringify(started.body)).toBe(200)
  const paying = await req('POST', `/api/fundraising/give/${started.body.token}/pay`, {}, actor)
  await inContext(() => recordAnswer(paying.body.attemptId, { state: 'succeeded', providerRef: `cc_${paying.body.attemptId}` }, { kind: 'poll' }))
  return (await rows<{ id: string }>('SELECT id FROM fundraising_donations ORDER BY created_at DESC, id DESC LIMIT 1'))[0]!.id
}

let general = ''
let roof = ''
let production = ''
beforeAll(async () => {
  setClock(NOV_24)
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising', 'cardco']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(newId('ppa'), NOV_24, NOV_24).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  general = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  roof = (await req('POST', '/api/fundraising/funds', { name: 'Roof appeal', purpose: 'Mending the roof', restricted: true, offered: true })).body.fundId
  production = newId('prd')
  await env.DB.prepare("INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, 'medea', 'Medea', 'own', 'published', 1, 1, 0, 0, ?)").bind(production, NOV_24).run()
})

describe('refunding a gift (FR-18, D6)', () => {
  it('asks Payments to refund the gift\'s own part, and no more than is left', async () => {
    const id = await give({ amountMinor: 2500 })
    const page = await req('GET', `/api/fundraising/donations/${id}`)
    expect(page.body.can).toEqual({ refund: true, correct: true })
    expect((await req('POST', `/api/fundraising/donations/${id}/refund`, { amountMinor: 3000 })).body.code).toBe('fundraising.refund.too-much')
    const asked = await req('POST', `/api/fundraising/donations/${id}/refund`, { amountMinor: 1000 })
    expect(asked.status, JSON.stringify(asked.body)).toBe(200)
    expect(['requested', 'approved']).toContain(asked.body.state)
    const [refund] = await rows<{ amount_minor: number, owner_record: string }>(
      'SELECT r.amount_minor, p.owner_record FROM payments_refunds r JOIN payments_intent_parts p ON p.id = r.part_id WHERE r.id = ?', asked.body.refundId)
    expect(refund).toEqual({ amount_minor: 1000, owner_record: id })
  })

  it('refuses the donor themselves, though they hold the ability', async () => {
    const donor = person(['fundraising.donation.view', 'fundraising.donation.refund', 'fundraising.donation.correct'])
    const id = await give({ amountMinor: 1500 }, donor)
    expect((await req('POST', `/api/fundraising/donations/${id}/refund`, { amountMinor: 500 }, donor)).body.code).toBe('core.access.own-record')
    expect((await req('POST', `/api/fundraising/donations/${id}/correct`, { campaignId: null, fundId: roof, reason: 'donor-asked' }, donor)).body.code).toBe('core.access.own-record')
  })

  it('needs the ability', async () => {
    const id = await give({ amountMinor: 1200 })
    expect((await req('POST', `/api/fundraising/donations/${id}/refund`, { amountMinor: 500 }, person(['fundraising.donation.view']))).status).toBe(403)
  })
})

describe('moving a gift (FR-19, D7)', () => {
  it('moves the gift and its money to another fund in one go', async () => {
    const id = await give({ amountMinor: 4000 })
    const [beforeGeneral, beforeRoof] = [await credited(general), await credited(roof)]
    const moved = await req('POST', `/api/fundraising/donations/${id}/correct`, { campaignId: null, fundId: roof, reason: 'entered-in-error' })
    expect(moved.status, JSON.stringify(moved.body)).toBe(200)
    expect(await credited(general)).toBe(beforeGeneral + 4000)
    expect(await credited(roof)).toBe(beforeRoof - 4000)
    expect((await rows<{ fund_id: string }>('SELECT fund_id FROM fundraising_donations WHERE id = ?', id))[0]!.fund_id).toBe(roof)
    expect((await rows<{ detail: string }>("SELECT detail FROM core_audit WHERE record_id = ? AND action = 'update'", id)).map(r => JSON.parse(r.detail))).toContainEqual(expect.objectContaining({ reason: 'entered-in-error', fundId: roof, wasFundId: general }))
    expect((await req('POST', `/api/fundraising/donations/${id}/correct`, { campaignId: null, fundId: roof, reason: 'entered-in-error' })).body.code).toBe('fundraising.correct.same')
  })

  it('asks for confirmation to take a gift out of a restricted fund', async () => {
    const id = await give({ amountMinor: 2000, fundId: roof })
    const refused = await req('POST', `/api/fundraising/donations/${id}/correct`, { campaignId: null, fundId: general, reason: 'donor-asked' })
    expect(refused.body.code).toBe('fundraising.correct.restricted')
    const confirmed = await req('POST', `/api/fundraising/donations/${id}/correct`, { campaignId: null, fundId: general, reason: 'donor-asked', confirmRestricted: true })
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200)
  })

  it('moves a gift into a campaign, taking the campaign\'s fund and show', async () => {
    const made = await req('POST', '/api/fundraising/campaigns', {
      slug: 'medea-appeal', title: 'Medea appeal', summary: 'Help us stage Medea.', body: null, fundId: roof, productionId: production,
      targetMinor: null, offsetMinor: 0, offsetNote: null, opensAt: NOV_24 - 1000, closesAt: null, listNames: false, listAmounts: 'none',
    })
    const campaignId = made.body.campaignId
    await req('PATCH', `/api/fundraising/campaigns/${campaignId}`, { step: 'publish' })
    const id = await give({ amountMinor: 1800 })
    await req('POST', `/api/fundraising/donations/${id}/correct`, { campaignId, reason: 'entered-in-error' })
    expect((await rows('SELECT fund_id, campaign_id, production_id FROM fundraising_donations WHERE id = ?', id))[0]).toEqual({ fund_id: roof, campaign_id: campaignId, production_id: production })
    const [entry] = await rows<{ production_id: string | null }>('SELECT e.production_id FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.scope = ? AND e.amount_minor = -1800', roof)
    expect(entry!.production_id).toBe(production)
  })
})

describe('campaigns for a show (T3, part 5)', () => {
  it('lists a production\'s campaigns, and closes the open ones when it is cancelled', async () => {
    const later = await req('POST', '/api/fundraising/campaigns', {
      slug: 'medea-tour', title: 'Medea on tour', summary: 'Take Medea on tour.', body: null, fundId: roof, productionId: production,
      targetMinor: null, offsetMinor: 0, offsetNote: null, opensAt: NOV_24 + DAY, closesAt: null, listNames: false, listAmounts: 'none',
    })
    await req('PATCH', `/api/fundraising/campaigns/${later.body.campaignId}`, { step: 'publish' })
    const listed = await req('GET', `/api/fundraising/productions/${production}/campaigns`)
    expect(listed.body.campaigns.map((c: { slug: string, state: string }) => [c.slug, c.state]).sort()).toEqual([['medea-appeal', 'open'], ['medea-tour', 'draft']])
    await commit(unit => productionCancelled({ payload: { productionId: production, reason: 'weather' } } as never, unit))
    expect((await rows<{ state: string }>("SELECT state FROM fundraising_campaigns WHERE slug = 'medea-appeal'"))[0]!.state).toBe('closed')
    expect(await rows("SELECT state, published_at FROM fundraising_campaigns WHERE slug = 'medea-tour'")).toEqual([{ state: 'draft', published_at: null }])
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.campaign-closed-cancelled' AND account_id = ?", treasurer.accountId)).toHaveLength(1)
    await commit(unit => productionCancelled({ payload: { productionId: production, reason: 'weather' } } as never, unit))
    expect(await rows("SELECT 1 FROM core_events WHERE name = 'fundraising.campaign.closed'")).toHaveLength(1)
  })
})
