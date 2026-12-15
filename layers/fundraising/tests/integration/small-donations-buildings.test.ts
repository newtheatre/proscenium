// Community buildings for the Small Donations Scheme (FR-46, SD5): each named space has a limit of its
// own, as big as the annual cap, for small gifts collected in it; a fund's collection says where.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { call, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'
import { createVenue } from '../../../core/server/places/service'
import { venueInput } from '../../../core/server/places/input'
import defaultFund from '../../server/listeners/default-fund'
import startPost from '../../server/api/fundraising/claims/index.post'
import oneGet from '../../server/api/fundraising/claims/[id]/index.get'
import collectionsGet from '../../server/api/fundraising/collections/index.get'
import collectionsPost from '../../server/api/fundraising/collections/index.post'
import choicesGet from '../../server/api/fundraising/spaces/choices.get'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/fundraising/claims': startPost,
  'GET /api/fundraising/claims/:id': oneGet,
  'GET /api/fundraising/collections': collectionsGet,
  'POST /api/fundraising/collections': collectionsPost,
  'GET /api/fundraising/spaces/choices': choicesGet,
})
const officer = person(['fundraising.claim.prepare', 'fundraising.collection.record', 'fundraising.settings.manage'])

async function req<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor: officer, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit<T>(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => Promise<T> | T): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await write(unit.view())
    await unit.commit()
    return out
  })
}
const setting = (key: string, value: unknown) => commit(unit => changeSetting(unit, key, value, { confirm: true }))

let fund = ''
let hall = ''
let reference = 4000 // not-policy: a test's first gift reference

async function gift(amountMinor: number, receivedOn: string, giftAid = false): Promise<string> {
  const id = newId('gdn')
  reference += 1
  await env.DB.prepare(`INSERT INTO fundraising_donations (id, reference, contact_email, amount_minor, currency, fund_id, channel, state, received_on, gift_aid, declaration_id, sds_status, created_at, updated_at)
    VALUES (?, ?, 'donor@example.org', ?, 'GBP', ?, ?, 'received', ?, ?, ?, ?, ?, ?)`)
    .bind(id, `G-${reference}`, amountMinor, fund, giftAid ? 'online' : 'collection', receivedOn, giftAid ? 'eligible' : 'none', giftAid ? 'gdc_hall' : null, giftAid ? 'none' : 'eligible', NOV_29, NOV_29).run()
  return id
}
async function collectedIn(spaceId: string, amountMinor: number, collectedOn: string): Promise<void> {
  const donationId = await gift(amountMinor, collectedOn)
  await env.DB.prepare(`INSERT INTO fundraising_collections (id, collected_on, space_id, fund_id, total_minor, over_limit_minor, currency, counted_by_id, donation_id, created_at)
    VALUES (?, ?, ?, ?, ?, 0, 'GBP', 'acc_counter', ?, ?)`).bind(newId('gco'), collectedOn, spaceId, fund, amountMinor, donationId, NOV_29).run()
}

beforeAll(async () => {
  setClock(NOV_29)
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  await setting('core.locale.time-zone', 'Europe/London')
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  await setting('fundraising.gift-aid.charity-name', 'New Theatre Trust')
  await setting('fundraising.gift-aid.hmrc-reference', 'AB12345')
  await setting('fundraising.gift-aid.enabled', true)
  await setting('fundraising.small-donations.enabled', true)
  await setting('fundraising.small-donations.annual-cap', 4000)
  hall = (await commit(unit => createVenue(unit, venueInput.parse({ name: 'Village hall' })))).spaceId
  const wording = (await inContext(() => currentPolicyVersion('gift-aid')))!.id
  await env.DB.prepare("INSERT INTO fundraising_declarations (id, contact_email, title, first_name, last_name, house, postcode, kind, covers_from, made_on, method, wording_version_id, created_at) VALUES ('gdc_hall', 'donor@example.org', 'Dr', 'Ada', 'Lovelace', '12', 'NG7 2RD', 'enduring', '2022-04-06', '2026-09-01', 'online', ?, ?)")
    .bind(wording, NOV_29).run()
  await gift(5000, '2026-10-01', true)
  await gift(3000, '2026-10-05')
  await gift(2000, '2026-10-06')
  await collectedIn(hall, 6000, '2026-10-07')
})

describe('community buildings (SD5)', () => {
  it('offers the theatre\'s spaces for the setting, and a fund\'s collection may say which building', async () => {
    expect((await req('GET', '/api/fundraising/spaces/choices')).body.items).toContainEqual({ value: hall, label: 'Village hall' })
    expect((await req('GET', '/api/fundraising/collections')).body.buildings).toEqual([])
    await setting('fundraising.small-donations.community-buildings', [hall])
    expect((await req('GET', '/api/fundraising/collections')).body.buildings).toEqual([{ id: hall, name: 'Village hall' }])
    const made = await req('POST', '/api/fundraising/collections', { fundId: fund, beneficiaryName: null, collectedOn: '2026-11-28', performanceId: null, spaceId: hall, totalMinor: 1000 })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await rows('SELECT space_id FROM fundraising_collections WHERE id = ?', made.body.collectionId)).toEqual([{ space_id: hall }])
    const nowhere = await req('POST', '/api/fundraising/collections', { fundId: fund, beneficiaryName: null, collectedOn: '2026-11-28', performanceId: null, spaceId: 'spc_none', totalMinor: 1000 })
    expect([nowhere.status, nowhere.body.code]).toEqual([404, 'core.not-found'])
  })

  it('gives a building its own cap, for the gifts collected in it', async () => {
    const started = await req('POST', '/api/fundraising/claims', { upTo: '2026-11-01' })
    expect(started.status, JSON.stringify(started.body)).toBe(200)
    const one = await req('GET', `/api/fundraising/claims/${started.body.claimId}`)
    expect(one.body.claim.smallDonations).toMatchObject({ eligibleMinor: 11000, buildings: [{ spaceId: hall, eligibleMinor: 6000 }], capMinor: 4000, totalMinor: 8000, topupMinor: 2000 })
    expect(one.body.buildings).toEqual([{ id: hall, name: 'Village hall' }])
  })
})
