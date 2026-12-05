// Gift Aid declarations (FR-20 to FR-22; rules G1 to G9, G11): Gift Aid needs the charity's name and
// reference; a donor declares with a gift on the Give page, or afterwards from the thanks page or the
// single-use Add Gift Aid link; each received gift settles eligible or ineligible with a reason.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, linkTokens, newId, openSpecial, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { recordAnswer } from '../../../payments/server/services'
import { call, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import { claimDeadline, coverOf, pastFourYears } from '../../server/gift-aid'
import optionsGet from '../../server/api/fundraising/give/options.get'
import givePost from '../../server/api/fundraising/give/index.post'
import thanksGet from '../../server/api/fundraising/give/[token]/index.get'
import thanksGiftAidPost from '../../server/api/fundraising/give/[token]/gift-aid.post'
import payPost from '../../server/api/fundraising/give/[token]/pay.post'
import linkGet from '../../server/api/fundraising/gift-aid/[token]/index.get'
import linkPost from '../../server/api/fundraising/gift-aid/[token]/index.post'
import donationsPost from '../../server/api/fundraising/donations/index.post'
import settlement from '../../server/contributions/payments.settlement/fundraising'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const handle = server({
  'GET /api/fundraising/give/options': optionsGet,
  'POST /api/fundraising/give': givePost,
  'GET /api/fundraising/give/:token': thanksGet,
  'POST /api/fundraising/give/:token/gift-aid': thanksGiftAidPost,
  'POST /api/fundraising/give/:token/pay': payPost,
  'GET /api/fundraising/gift-aid/:token': linkGet,
  'POST /api/fundraising/gift-aid/:token': linkPost,
  'POST /api/fundraising/donations': donationsPost,
})
const treasurer = person(['fundraising.donation.record'])
type Who = ReturnType<typeof person> | null

async function req<T = any>(method: string, path: string, body?: unknown, actor: Who = null): Promise<{ status: number, body: T }> {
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

let version = 0
const declaration = (over: Record<string, unknown> = {}) => ({ firstName: 'Ada', lastName: 'Lovelace', house: '12', postcode: 'ng7 2rd', scope: 'enduring', wordingVersion: version, ...over })

async function give(body: Record<string, unknown>, actor: Who = null): Promise<{ id: string, token: string }> {
  const started = await req('POST', '/api/fundraising/give', { amountMinor: 1000, ...(actor ? {} : { email: 'ada@example.org' }), ...body }, actor)
  expect(started.status, JSON.stringify(started.body)).toBe(200)
  const paying = await req('POST', `/api/fundraising/give/${started.body.token}/pay`, {}, actor)
  await inContext(() => recordAnswer(paying.body.attemptId, { state: 'succeeded', providerRef: `cc_${paying.body.attemptId}` }, { kind: 'poll' }))
  const hash = await inContext(() => linkTokens.hash(started.body.token))
  const [row] = await rows<{ id: string }>('SELECT id FROM fundraising_donations WHERE link_hash = ?', hash)
  return { id: row!.id, token: started.body.token }
}

const gift = async (id: string) => (await rows<{ gift_aid: string, gift_aid_reason: string | null, declaration_id: string | null }>('SELECT gift_aid, gift_aid_reason, declaration_id FROM fundraising_donations WHERE id = ?', id))[0]!
const thanksFor = (id: string) => rows<{ type_key: string }>("SELECT type_key FROM core_notifications WHERE subject_id = ? AND type_key LIKE 'fundraising.donation-thanks%'", id)

async function linkOf(id: string): Promise<string> {
  const [row] = await rows<{ sealed_variables: string }>("SELECT sealed_variables FROM core_notifications WHERE type_key = 'fundraising.donation-thanks-add-gift-aid' AND subject_id = ?", id)
  const sealed = JSON.parse((await inContext(() => openSpecial(row!.sealed_variables)))!) as { link: string }
  return sealed.link.split('/support/gift-aid/')[1]!
}

beforeAll(async () => {
  setClock(NOV_24)
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  // A payment settles outside a request, so the Add Gift Aid link needs the site's recorded address.
  await commit(unit => changeSetting(unit, 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising', 'cardco']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(newId('ppa'), NOV_24, NOV_24).run()
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES ('ppa_bank', 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(NOV_24, NOV_24).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
})

describe('switching Gift Aid on (G11)', () => {
  it('is refused without the charity\'s name and HMRC reference, and offers nothing while off', async () => {
    expect((await req('GET', '/api/fundraising/give/options')).body.giftAid).toBeNull()
    await expect(commit(unit => changeSetting(unit, 'fundraising.gift-aid.enabled', true, { confirm: true }))).rejects.toMatchObject({ code: 'core.setting.rule-failed' })
    await commit(async (unit) => {
      await changeSetting(unit, 'fundraising.gift-aid.charity-name', 'New Theatre Trust', { confirm: true })
      await changeSetting(unit, 'fundraising.gift-aid.hmrc-reference', 'AB12345', { confirm: true })
    })
    await commit(unit => changeSetting(unit, 'fundraising.gift-aid.enabled', true, { confirm: true }))
    version = (await inContext(() => currentPolicyVersion('gift-aid')))!.number
    expect((await req('GET', '/api/fundraising/give/options')).body.giftAid).toEqual({ version, charity: 'New Theatre Trust', ratePercent: 25 })
  })
})

describe('the rules (G1, G5)', () => {
  it('reaches back to 6 April four tax years before, and gives four years after the accounting year', async () => {
    expect(pastFourYears('2026-11-24')).toBe('2022-04-06')
    expect(pastFourYears('2026-04-05')).toBe('2021-04-06')
    expect(await inContext(() => claimDeadline('2026-11-24'))).toBe('2031-07-31')
    const single = { id: 'a', kind: 'single' as const, donationId: 'gift', coversFrom: '2026-11-24', madeOn: '2026-11-24', createdAt: 1, endsOn: null }
    const ended = { id: 'b', kind: 'enduring' as const, donationId: null, coversFrom: '2022-04-06', madeOn: '2026-01-01', createdAt: 2, endsOn: '2026-06-01' }
    expect(coverOf({ id: 'gift', receivedOn: '2026-11-24' }, [single, ended])?.id).toBe('a')
    expect(coverOf({ id: 'other', receivedOn: '2026-05-31' }, [single, ended])?.id).toBe('b')
    expect(coverOf({ id: 'other', receivedOn: '2026-06-01' }, [single, ended])).toBeNull()
  })
})

describe('declaring on the Give page (FR-20)', () => {
  it('covers the gift with an enduring declaration, thanks with what Gift Aid adds, and confirms the declaration', async () => {
    const { id } = await give({ giftAid: declaration() })
    const [made] = await rows<Record<string, unknown>>('SELECT * FROM fundraising_declarations WHERE contact_email = ?', 'ada@example.org')
    expect(made).toMatchObject({ kind: 'enduring', covers_from: '2022-04-06', made_on: '2026-11-24', method: 'online', postcode: 'NG7 2RD', first_name: 'Ada', donation_id: null, account_id: null })
    expect(await gift(id)).toEqual({ gift_aid: 'eligible', gift_aid_reason: null, declaration_id: made!.id })
    expect((await thanksFor(id)).map(r => r.type_key)).toEqual(['fundraising.donation-thanks-gift-aid'])
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.declaration-confirmed' AND subject_id = ?", made!.id)).toHaveLength(1)
  })

  it('refuses a postcode that is not one, and a declaration whose wording has changed', async () => {
    const bad = await req('POST', '/api/fundraising/give', { amountMinor: 1000, email: 'b@example.org', giftAid: declaration({ postcode: 'nowhere' }) })
    expect(bad.body.code).toBe('fundraising.gift-aid.postcode')
    const stale = await req('POST', '/api/fundraising/give', { amountMinor: 1000, email: 'b@example.org', giftAid: declaration({ wordingVersion: version + 1 }) })
    expect(stale.body.code).toBe('fundraising.gift-aid.wording-changed')
    const abroad = await req('POST', '/api/fundraising/give', { amountMinor: 1000, email: 'b@example.org', giftAid: declaration({ postcode: undefined, overseas: true, scope: 'single' }) })
    expect(abroad.status, JSON.stringify(abroad.body)).toBe(200)
  })

  it('covers the donor\'s earlier gifts too, with an enduring declaration made on the Give page (G1, G6)', async () => {
    const earlier = await give({ email: 'mary@example.org' })
    expect(await gift(earlier.id)).toMatchObject({ gift_aid: 'ineligible', gift_aid_reason: 'no-declaration' })
    await give({ email: 'mary@example.org', giftAid: declaration({ firstName: 'Mary', lastName: 'Somerville' }) })
    const [made] = await rows<{ id: string }>("SELECT id FROM fundraising_declarations WHERE contact_email = 'mary@example.org'")
    expect(await gift(earlier.id)).toEqual({ gift_aid: 'eligible', gift_aid_reason: null, declaration_id: made!.id })
  })

  it('makes the declaration only once the gift is paid for, and none for a gift never paid (ruling 12)', async () => {
    const started = await req('POST', '/api/fundraising/give', { amountMinor: 1000, email: 'hedy@example.org', giftAid: declaration({ firstName: 'Hedy', lastName: 'Lamarr' }) })
    expect(started.status, JSON.stringify(started.body)).toBe(200)
    expect(await rows("SELECT 1 FROM fundraising_declarations WHERE contact_email = 'hedy@example.org'")).toEqual([])
    const paying = await req('POST', `/api/fundraising/give/${started.body.token}/pay`, {})
    await inContext(() => recordAnswer(paying.body.attemptId, { state: 'succeeded', providerRef: `cc_${paying.body.attemptId}` }, { kind: 'poll' }))
    const [made] = await rows<{ id: string }>("SELECT id FROM fundraising_declarations WHERE contact_email = 'hedy@example.org'")
    const hash = await inContext(() => linkTokens.hash(started.body.token))
    expect(await rows('SELECT gift_aid, declaration_id, gift_aid_declaring FROM fundraising_donations WHERE link_hash = ?', hash)).toEqual([{ gift_aid: 'eligible', declaration_id: made!.id, gift_aid_declaring: null }])

    const unpaid = await req('POST', '/api/fundraising/give', { amountMinor: 1000, email: 'nobody@example.org', giftAid: declaration() })
    const [pending] = await rows<{ id: string, intent_id: string, part_id: string }>('SELECT id, intent_id, part_id FROM fundraising_donations WHERE link_hash = ?', await inContext(() => linkTokens.hash(unpaid.body.token)))
    await commit(unit => settlement.release(unit, { id: pending!.part_id, intentId: pending!.intent_id, record: pending!.id } as never))
    expect(await rows('SELECT state, gift_aid_declaring FROM fundraising_donations WHERE id = ?', pending!.id)).toEqual([{ state: 'abandoned', gift_aid_declaring: null }])
    expect(await rows("SELECT 1 FROM fundraising_declarations WHERE contact_email = 'nobody@example.org'")).toEqual([])
  })

  it('supersedes the declaration in force when the donor makes a new one', async () => {
    const [before] = await rows<{ id: string }>("SELECT id FROM fundraising_declarations WHERE contact_email = 'ada@example.org' AND kind = 'enduring'")
    await give({ giftAid: declaration({ house: 'Flat 3' }) })
    expect(await rows('SELECT ends_on, reason FROM fundraising_declaration_ends WHERE declaration_id = ?', before!.id)).toEqual([{ ends_on: '2026-11-24', reason: 'superseded' }])
    const [newer] = await rows<{ supersedes_id: string }>("SELECT supersedes_id FROM fundraising_declarations WHERE contact_email = 'ada@example.org' AND house = 'Flat 3'")
    expect(newer!.supersedes_id).toBe(before!.id)
  })
})

describe('adding Gift Aid afterwards (FR-22, G6)', () => {
  it('leaves a gift with no declaration waiting for one, with the link in its thanks and on the thanks page', async () => {
    const { id, token } = await give({ email: 'ida@example.org' })
    expect(await gift(id)).toMatchObject({ gift_aid: 'ineligible', gift_aid_reason: 'no-declaration' })
    expect((await thanksFor(id)).map(r => r.type_key)).toEqual(['fundraising.donation-thanks-add-gift-aid'])
    const thanks = await req('GET', `/api/fundraising/give/${token}`)
    expect(thanks.body).toMatchObject({ giftAid: 'ineligible', addGiftAid: { version, charity: 'New Theatre Trust', ratePercent: 25 } })
  })

  it('takes a declaration once from the emailed link, and the link is then used up', async () => {
    const { id } = await give({ email: 'charles@example.org' })
    const link = await linkOf(id)
    const opened = await req('GET', `/api/fundraising/gift-aid/${link}`)
    expect(opened.body).toMatchObject({ amountMinor: 1000, currency: 'GBP', fund: 'General fund', receivedOn: '2026-11-24' })
    const made = await req('POST', `/api/fundraising/gift-aid/${link}`, declaration({ firstName: 'Charles', lastName: 'Babbage', scope: 'single' }))
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await gift(id)).toMatchObject({ gift_aid: 'eligible', gift_aid_reason: null })
    expect((await req('GET', `/api/fundraising/gift-aid/${link}`)).body.code).toBe('fundraising.gift-aid.link-used')
    expect((await req('POST', `/api/fundraising/gift-aid/${link}`, declaration({ scope: 'single' }))).body.code).toBe('fundraising.gift-aid.link-used')
  })

  it('takes a declaration from the thanks page, which also covers the donor\'s other gifts of the past four years', async () => {
    const first = await give({ email: 'grace@example.org' })
    const second = await give({ email: 'grace@example.org' })
    const added = await req('POST', `/api/fundraising/give/${second.token}/gift-aid`, declaration({ firstName: 'Grace', lastName: 'Hopper' }))
    expect(added.status, JSON.stringify(added.body)).toBe(200)
    expect((await gift(first.id)).gift_aid).toBe('eligible')
    expect((await gift(second.id)).gift_aid).toBe('eligible')
    expect((await req('POST', `/api/fundraising/give/${second.token}/gift-aid`, declaration())).body.code).toBe('fundraising.gift-aid.not-needed')
  })

  it('never offers Gift Aid on an organisation\'s gift', async () => {
    const made = await req('POST', '/api/fundraising/donations', { organisation: 'The Lace Trust', email: 'trust@example.org', amountMinor: 5000, howReceived: 'cheque', receivedOn: '2026-11-20', providerAccountId: 'ppa_bank', reference: 'CHQ 1' }, treasurer)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await gift(made.body.donationId)).toMatchObject({ gift_aid: 'ineligible', gift_aid_reason: 'organisation' })
    expect((await thanksFor(made.body.donationId)).map(r => r.type_key)).toEqual(['fundraising.donation-thanks'])
  })
})
