// Your giving (A1, A2, FR-23, FR-48; rules G8, K3): a signed-in donor sees their own gifts and
// declarations, cancels their declaration from tomorrow or later, and stops their amount showing.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, linkTokens, newId, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { recordAnswer } from '../../../payments/server/services'
import { call, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import countMine from '../../server/contributions/core.count/mine'
import givePost from '../../server/api/fundraising/give/index.post'
import payPost from '../../server/api/fundraising/give/[token]/pay.post'
import mineGet from '../../server/api/fundraising/mine/index.get'
import cancelPost from '../../server/api/fundraising/mine/declarations/[id]/cancel.post'
import declarePost from '../../server/api/fundraising/mine/declarations/index.post'
import hidePost from '../../server/api/fundraising/mine/gifts/[id]/hide-amount.post'
import givingGet from '../../server/api/fundraising/accounts/[id]/giving.get'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/fundraising/give': givePost,
  'POST /api/fundraising/give/:token/pay': payPost,
  'GET /api/fundraising/mine': mineGet,
  'POST /api/fundraising/mine/declarations/:id/cancel': cancelPost,
  'POST /api/fundraising/mine/declarations': declarePost,
  'POST /api/fundraising/mine/gifts/:id/hide-amount': hidePost,
  'GET /api/fundraising/accounts/:id/giving': givingGet,
})
const donor = person([])
const stranger = person([])
type Who = ReturnType<typeof person>

async function req<T = any>(method: string, path: string, body: unknown, actor: Who): Promise<{ status: number, body: T }> {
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

async function give(body: Record<string, unknown>, who: Who = donor): Promise<string> {
  const started = await req('POST', '/api/fundraising/give', { amountMinor: 1500, ...body }, who)
  expect(started.status, JSON.stringify(started.body)).toBe(200)
  const paying = await req('POST', `/api/fundraising/give/${started.body.token}/pay`, {}, who)
  await inContext(() => recordAnswer(paying.body.attemptId, { state: 'succeeded', providerRef: `cc_${paying.body.attemptId}` }, { kind: 'poll' }))
  const hash = await inContext(() => linkTokens.hash(started.body.token))
  return (await rows<{ id: string }>('SELECT id FROM fundraising_donations WHERE link_hash = ?', hash))[0]!.id
}

let first = ''
let version = 0
beforeAll(async () => {
  setClock(NOV_24)
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  await commit(unit => changeSetting(unit, 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising', 'cardco']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(newId('ppa'), NOV_24, NOV_24).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  await commit(async (unit) => {
    await changeSetting(unit, 'fundraising.gift-aid.charity-name', 'New Theatre Trust', { confirm: true })
    await changeSetting(unit, 'fundraising.gift-aid.hmrc-reference', 'AB12345', { confirm: true })
  })
  await commit(unit => changeSetting(unit, 'fundraising.gift-aid.enabled', true, { confirm: true }))
  version = (await inContext(() => currentPolicyVersion('gift-aid')))!.number
  first = await give({ giftAid: { firstName: 'Ada', lastName: 'Lovelace', house: '12', postcode: 'NG7 2RD', scope: 'enduring', wordingVersion: version } })
})

describe('your giving (A1)', () => {
  it('shows the donor their own gifts with Gift Aid and their declaration, and nobody else\'s', async () => {
    const mine = await req('GET', '/api/fundraising/mine', undefined, donor)
    expect(mine.status, JSON.stringify(mine.body)).toBe(200)
    expect(mine.body.giftAid).toBe(true)
    expect(mine.body.gifts).toEqual([expect.objectContaining({ id: first, amountMinor: 1500, giftAid: 'eligible', fund: 'General fund' })])
    expect(mine.body.declarations).toEqual([expect.objectContaining({ kind: 'enduring', coversFrom: '2022-04-06', endsOn: null })])
    expect((await req('GET', '/api/fundraising/mine', undefined, stranger)).body.gifts).toEqual([])
    expect(await inContext(() => countMine.value(donor))).toBe(2)
    expect(await inContext(() => countMine.value(stranger))).toBe(0)
  })
})

describe('adding Gift Aid from Your giving (FR-23a, ruling 12)', () => {
  const declaring = (scope: 'single' | 'enduring' = 'enduring') => ({ firstName: 'Grace', lastName: 'Hopper', house: '3', postcode: 'ng1 5ab', scope, wordingVersion: version })

  it('makes an enduring declaration on the donor\'s received gifts without giving again, and covers them', async () => {
    const giver = person([])
    await give({}, giver)
    await give({ amountMinor: 2500 }, giver)
    const before = await req('GET', '/api/fundraising/mine', undefined, giver)
    expect(before.body.declare).toEqual({ offer: expect.objectContaining({ version }), gifts: 2 })
    expect((await req('POST', '/api/fundraising/mine/declarations', declaring('single'), giver)).body.code).toBe('fundraising.gift-aid.enduring-only')
    const made = await req('POST', '/api/fundraising/mine/declarations', declaring(), giver)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const after = await req('GET', '/api/fundraising/mine', undefined, giver)
    expect(after.body.declare).toBeNull()
    expect(after.body.declarations).toEqual([expect.objectContaining({ kind: 'enduring', coversFrom: '2022-04-06', postcode: 'NG1 5AB', endsOn: null })])
    expect(after.body.gifts.map((g: { giftAid: string }) => g.giftAid)).toEqual(['eligible', 'eligible'])
    expect(await rows('SELECT method, donation_id FROM fundraising_declarations WHERE account_id = ?', giver.accountId)).toEqual([{ method: 'online', donation_id: null }])
    expect((await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.declaration-confirmed' AND account_id = ?", giver.accountId)).length).toBe(1)
    // The declaration just made is in force, so a second is refused before looking for a gift to cover.
    expect((await req('POST', '/api/fundraising/mine/declarations', declaring(), giver)).body.code).toBe('fundraising.gift-aid.in-force')
  })

  it('offers nothing and refuses while an enduring declaration is in force, even beside a gift it does not reach', async () => {
    const giver = person([])
    await give({ giftAid: { ...declaring(), firstName: 'Ada', lastName: 'Lovelace' } }, giver)
    // As a gift kept under a merged-away account looks: received, uncovered, while the survivor's declaration stands.
    const other = await give({ amountMinor: 2000 }, giver)
    await rows("UPDATE fundraising_donations SET gift_aid = 'ineligible', gift_aid_reason = 'no-declaration' WHERE id = ?", other)
    expect((await req('GET', '/api/fundraising/mine', undefined, giver)).body.declare).toBeNull()
    const refused = await req('POST', '/api/fundraising/mine/declarations', declaring(), giver)
    expect([refused.status, refused.body.code]).toEqual([409, 'fundraising.gift-aid.in-force'])
    expect(await rows("SELECT kind FROM fundraising_declarations WHERE account_id = ? AND kind = 'enduring'", giver.accountId)).toEqual([{ kind: 'enduring' }])
  })

  it('refuses someone with no received gift for it to cover, as an online declaration needs one', async () => {
    const nobody = person([])
    expect((await req('GET', '/api/fundraising/mine', undefined, nobody)).body.declare).toBeNull()
    expect((await req('POST', '/api/fundraising/mine/declarations', declaring(), nobody)).body.code).toBe('fundraising.gift-aid.nothing-to-cover')
    expect(await rows('SELECT 1 FROM fundraising_declarations WHERE account_id = ?', nobody.accountId)).toEqual([])
  })
})

describe('the Giving tab on a person\'s account (FR-17)', () => {
  it('shows staff the person\'s gifts, and their declarations only to those who may see declarations', async () => {
    const path = `/api/fundraising/accounts/${donor.accountId}/giving`
    const both = await req('GET', path, undefined, person(['fundraising.donation.view', 'fundraising.declaration.view']))
    expect(both.status, JSON.stringify(both.body)).toBe(200)
    expect(both.body.gifts).toEqual([expect.objectContaining({ id: first, amountMinor: 1500, giftAid: 'eligible' })])
    expect(both.body.declarations).toEqual([expect.objectContaining({ firstName: 'Ada', kind: 'enduring' })])
    const giftsOnly = await req('GET', path, undefined, person(['fundraising.donation.view']))
    expect(giftsOnly.body).toMatchObject({ gifts: [{ id: first }], declarations: null })
    expect((await req('GET', `/api/fundraising/accounts/${stranger.accountId}/giving`, undefined, person(['fundraising.donation.view']))).body.gifts).toEqual([])
    expect((await req('GET', path, undefined, stranger)).status).toBe(403)
  })
})

describe('cancelling Gift Aid (A2, G8)', () => {
  it('ends the donor\'s own declaration from tomorrow or later; nobody else may', async () => {
    const id = (await req('GET', '/api/fundraising/mine', undefined, donor)).body.declarations[0].id
    expect((await req('POST', `/api/fundraising/mine/declarations/${id}/cancel`, {}, stranger)).status).toBe(404)
    expect((await req('POST', `/api/fundraising/mine/declarations/${id}/cancel`, { endsOn: '2026-11-24' }, donor)).body.code).toBe('fundraising.declaration.ends-too-soon')
    const cancelled = await req('POST', `/api/fundraising/mine/declarations/${id}/cancel`, { endsOn: '2026-12-01' }, donor)
    expect(cancelled.body).toEqual({ endsOn: '2026-12-01' })
    expect(await rows('SELECT reason, recorded_by FROM fundraising_declaration_ends WHERE declaration_id = ?', id)).toEqual([{ reason: 'donor-cancelled', recorded_by: donor.accountId }])
    expect((await rows<{ gift_aid: string }>('SELECT gift_aid FROM fundraising_donations WHERE id = ?', first))[0]!.gift_aid).toBe('eligible')
  })
})

describe('withdrawing a shown amount (K3)', () => {
  it('stops the donor\'s amount showing beside their name, once', async () => {
    await rows('UPDATE fundraising_donations SET show_amount = 1 WHERE id = ?', first)
    expect((await req('POST', `/api/fundraising/mine/gifts/${first}/hide-amount`, {}, stranger)).body.code).toBe('core.not-found')
    expect((await req('POST', `/api/fundraising/mine/gifts/${first}/hide-amount`, {}, donor)).status).toBe(200)
    expect((await rows<{ show_amount: number }>('SELECT show_amount FROM fundraising_donations WHERE id = ?', first))[0]!.show_amount).toBe(0)
    expect((await req('POST', `/api/fundraising/mine/gifts/${first}/hide-amount`, {}, donor)).body.code).toBe('core.not-found')
  })
})
