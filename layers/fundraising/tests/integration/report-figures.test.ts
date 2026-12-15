// Fundraising's figures for Reports (FR-34): gifts by fund, campaign, channel, production and month;
// Gift Aid to claim and claimed; campaigns' raised and targets; donors counted once.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import count from '../../server/contributions/core.measure/donations-count'
import total from '../../server/contributions/core.measure/donations-total'
import claimable from '../../server/contributions/core.measure/gift-aid-claimable'
import claimed from '../../server/contributions/core.measure/gift-aid-claimed'
import raised from '../../server/contributions/core.measure/campaign-raised'
import target from '../../server/contributions/core.measure/campaign-target'
import sponsorship from '../../server/contributions/core.measure/sponsorship-income'
import donors from '../../server/contributions/core.measure/donors'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const NOV_10 = Date.UTC(2026, 10, 10, 12) // not-policy: a test's moment

async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const read = (m: { read?: (q: never) => unknown }, query: Record<string, unknown>) => inContext(() => m.read!({ from: '2026-11-01', to: '2026-11-30', by: [], ...query } as never))

let fund = ''
let campaign = ''
let medea = ''
let reference = 3000 // not-policy: a test's first gift reference

interface Gift { amountMinor: number, receivedOn: string, channel?: string, email?: string, campaignId?: string | null, productionId?: string | null, state?: string, refundedMinor?: number, giftAid?: string }
async function gift(g: Gift): Promise<string> {
  const id = newId('gdn')
  reference += 1
  await env.DB.prepare(`INSERT INTO fundraising_donations (id, reference, contact_email, amount_minor, refunded_minor, currency, fund_id, campaign_id, production_id, channel, state, received_on, gift_aid, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'GBP', ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, `G-${reference}`, g.email ?? 'donor@example.org', g.amountMinor, g.refundedMinor ?? 0, fund, g.campaignId ?? null, g.productionId ?? null, g.channel ?? 'online', g.state ?? 'received', g.receivedOn, g.giftAid ?? 'none', NOV_29, NOV_29).run()
  return id
}

async function claimOf(donationId: string, taxMinor: number): Promise<void> {
  const wording = (await inContext(() => currentPolicyVersion('gift-aid')))!.id
  const declaration = newId('gdc')
  await env.DB.prepare("INSERT INTO fundraising_declarations (id, contact_email, title, first_name, last_name, house, postcode, kind, covers_from, made_on, method, wording_version_id, created_at) VALUES (?, 'donor@example.org', 'Dr', 'Ada', 'Lovelace', '12', 'NG7 2RD', 'enduring', '2022-04-06', '2026-09-01', 'online', ?, ?)")
    .bind(declaration, wording, NOV_29).run()
  const claim = newId('gcl')
  await env.DB.prepare("INSERT INTO fundraising_claims (id, number, state, up_to, rate_percent, line_count, donations_minor, claimed_minor, currency, hmrc_reference, submitted_on, created_by, created_at, updated_at) VALUES (?, 1, 'submitted', '2026-11-01', 25, 1, ?, ?, 'GBP', 'HMRC 1', '2026-11-12', 'acc_lead', ?, ?)")
    .bind(claim, taxMinor * 4, taxMinor, NOV_29, NOV_29).run() // not-policy: a quarter is 25 per cent
  await env.DB.prepare("INSERT INTO fundraising_claim_lines (claim_id, donation_id, kind, amount_minor, tax_minor, declaration_id, created_at) VALUES (?, ?, 'claim', ?, ?, ?, ?)")
    .bind(claim, donationId, taxMinor * 4, taxMinor, declaration, NOV_29).run() // not-policy: a quarter is 25 per cent
}

beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES ('acc_lead', 'Ola Lead', 'invite', ?, ?)").bind(NOV_29, NOV_29).run()
  medea = newId('prd')
  await env.DB.prepare("INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, 'medea', 'Medea', 'own', 'published', 1, 1, 0, 0, ?)").bind(medea, NOV_29).run()
  campaign = newId('gcp')
  await env.DB.prepare(`INSERT INTO fundraising_campaigns (id, slug, title, summary, fund_id, production_id, target_minor, currency, offset_minor, offset_note, opens_at, state, show_total, count_gift_aid, created_by, created_at, updated_at)
    VALUES (?, 'roof', 'Roof', 'A new roof.', ?, ?, 100000, 'GBP', 5000, 'A bucket collection.', ?, 'open', 1, 0, 'acc_lead', ?, ?)`).bind(campaign, fund, medea, NOV_10, NOV_29, NOV_29).run()
  await commit(async (unit) => {
    await changeSetting(unit, 'fundraising.gift-aid.charity-name', 'New Theatre Trust', { confirm: true })
    await changeSetting(unit, 'fundraising.gift-aid.hmrc-reference', 'AB12345', { confirm: true })
  })
  await commit(unit => changeSetting(unit, 'fundraising.gift-aid.enabled', true, { confirm: true }))
  await gift({ amountMinor: 2000, receivedOn: '2026-11-02', email: 'ada@example.org', giftAid: 'eligible' })
  await gift({ amountMinor: 3000, receivedOn: '2026-11-15', email: 'ada@example.org', campaignId: campaign, productionId: medea, refundedMinor: 1000 })
  await gift({ amountMinor: 1000, receivedOn: '2026-11-20', channel: 'till', email: 'bo@example.org', state: 'refunded', refundedMinor: 1000 })
  await gift({ amountMinor: 4000, receivedOn: '2026-10-30', channel: 'till', email: 'cy@example.org', campaignId: campaign })
  await claimOf(await gift({ amountMinor: 4000, receivedOn: '2026-10-01', giftAid: 'claimed' }), 1000)
})

describe('FR-34: fundraising figures', () => {
  it('counts gifts received in the period and what they came to, less refunds', async () => {
    expect(await read(count, {})).toEqual({ rows: [{ keys: {}, value: 2 }] })
    expect(await read(total, {})).toEqual({ rows: [{ keys: {}, value: 4000, currency: 'GBP' }] })
    expect(await read(total, { from: '2026-10-01', by: ['month'] })).toMatchObject({ rows: [{ keys: { month: '2026-10' }, value: 8000 }, { keys: { month: '2026-11' }, value: 4000 }] })
    expect(await read(count, { by: ['fundraising.channel'] })).toMatchObject({ rows: [{ keys: { 'fundraising.channel': 'online' }, value: 2 }] })
    expect(await read(total, { by: ['fundraising.campaign'] })).toMatchObject({ rows: [{ keys: { 'fundraising.campaign': 'none' }, value: 2000 }, { keys: { 'fundraising.campaign': campaign }, value: 2000 }] })
    expect(await read(total, { scope: { production: medea } })).toMatchObject({ rows: [{ value: 2000 }] })
    expect(await read(total, { scope: { venue: 'ven_x' } })).toBe('unsupported')
  })

  it('reads Gift Aid still to claim at the current rate, and what claims submitted in the period claimed', async () => {
    expect(await read(claimable, { by: ['fundraising.fund'] })).toEqual({ rows: [{ keys: { 'fundraising.fund': fund }, value: 500, currency: 'GBP' }] })
    expect(await read(claimed, {})).toEqual({ rows: [{ keys: {}, value: 1000, currency: 'GBP' }] })
    expect(await read(claimed, { from: '2026-11-13' })).toEqual({ rows: [] })
  })

  it('adds money raised elsewhere to a campaign on the day it opened, and reads its target as it stands', async () => {
    expect(await read(raised, { by: ['fundraising.campaign'] })).toEqual({ rows: [{ keys: { 'fundraising.campaign': campaign }, value: 7000, currency: 'GBP' }] })
    expect(await read(raised, { from: '2026-10-01', to: '2026-10-31' })).toEqual({ rows: [{ keys: {}, value: 4000, currency: 'GBP' }] })
    expect(await read(target, { by: ['fundraising.campaign'] })).toEqual({ rows: [{ keys: { 'fundraising.campaign': campaign }, value: 100000, currency: 'GBP' }] })
    expect(await read(target, { from: '2026-10-01', to: '2026-10-31' })).toEqual({ rows: [] })
    expect(await read(raised, { by: ['month'] })).toBe('unsupported')
  })

  it('counts each donor once, and reads sponsorship income from the ledger', async () => {
    expect(await read(donors, {})).toEqual({ rows: [{ keys: {}, value: 1 }] })
    expect(await read(donors, { from: '2026-10-01' })).toEqual({ rows: [{ keys: {}, value: 3 }] })
    expect(await read(sponsorship, {})).toEqual({ rows: [] })
    expect(await read(sponsorship, { scope: { season: 'sea_x' } })).toBe('unsupported')
  })
})
