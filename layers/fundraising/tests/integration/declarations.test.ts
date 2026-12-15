// Gift Aid declarations for staff (C9, C10, FR-24; rules G7, G8): the list and one declaration with the
// gifts it covers; ending one from today or later, or as entered in error; a paper form; superseding.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, linkTokens, newId, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { recordAnswer } from '../../../payments/server/services'
import { call, deliver, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import givePost from '../../server/api/fundraising/give/index.post'
import payPost from '../../server/api/fundraising/give/[token]/pay.post'
import listGet from '../../server/api/fundraising/declarations/index.get'
import paperPost from '../../server/api/fundraising/declarations/index.post'
import oneGet from '../../server/api/fundraising/declarations/[id]/index.get'
import endPost from '../../server/api/fundraising/declarations/[id]/end.post'
import supersedePost from '../../server/api/fundraising/declarations/[id]/supersede.post'
import scansPost from '../../server/api/fundraising/declarations/scans.post'
import sweepRetention from '../../server/tasks/sweep-retention'
import donationsPost from '../../server/api/fundraising/donations/index.post'
import recordOptionsGet from '../../server/api/fundraising/donations/record-options.get'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/fundraising/give': givePost,
  'POST /api/fundraising/give/:token/pay': payPost,
  'GET /api/fundraising/declarations': listGet,
  'POST /api/fundraising/declarations': paperPost,
  'GET /api/fundraising/declarations/:id': oneGet,
  'POST /api/fundraising/declarations/:id/end': endPost,
  'POST /api/fundraising/declarations/:id/supersede': supersedePost,
  'POST /api/fundraising/declarations/scans': scansPost,
  'POST /api/fundraising/donations': donationsPost,
  'GET /api/fundraising/donations/record-options': recordOptionsGet,
})
const officer = person(['fundraising.declaration.manage'])
const viewer = person(['fundraising.declaration.view'])
type Who = ReturnType<typeof person> | null

async function req<T = any>(method: string, path: string, body?: unknown, actor: Who = officer): Promise<{ status: number, body: T }> {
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
const declarant = (over: Record<string, unknown> = {}) => ({ firstName: 'Ada', lastName: 'Lovelace', house: '12', postcode: 'NG7 2RD', wordingVersion: version, ...over })

async function give(email: string, giftAid?: Record<string, unknown>): Promise<string> {
  const started = await req('POST', '/api/fundraising/give', { amountMinor: 1000, email, ...(giftAid ? { giftAid: { ...declarant(), ...giftAid } } : {}) }, null)
  expect(started.status, JSON.stringify(started.body)).toBe(200)
  const paying = await req('POST', `/api/fundraising/give/${started.body.token}/pay`, {}, null)
  await inContext(() => recordAnswer(paying.body.attemptId, { state: 'succeeded', providerRef: `cc_${paying.body.attemptId}` }, { kind: 'poll' }))
  const hash = await inContext(() => linkTokens.hash(started.body.token))
  return (await rows<{ id: string }>('SELECT id FROM fundraising_donations WHERE link_hash = ?', hash))[0]!.id
}

const gift = async (id: string) => (await rows<{ gift_aid: string, gift_aid_reason: string | null, declaration_id: string | null }>('SELECT gift_aid, gift_aid_reason, declaration_id FROM fundraising_donations WHERE id = ?', id))[0]!
const declarationOf = async (email: string) => (await rows<{ id: string }>('SELECT id FROM fundraising_declarations WHERE contact_email = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', email))[0]!.id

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
})

describe('the declarations list and one declaration (C9, C10)', () => {
  it('lists declarations, searched by name or postcode, and shows the gifts one covers', async () => {
    const id = await give('ada@example.org', { scope: 'enduring' })
    const listed = await req('GET', '/api/fundraising/declarations?q=ng72rd', undefined, viewer)
    expect(listed.status, JSON.stringify(listed.body)).toBe(200)
    expect(listed.body.declarations).toHaveLength(1)
    expect(listed.body.declarations[0]).toMatchObject({ firstName: 'Ada', kind: 'enduring', method: 'online', endsOn: null })
    expect(listed.body.canManage).toBe(false)
    expect((await req('GET', '/api/fundraising/declarations?q=babbage', undefined, viewer)).body.declarations).toHaveLength(0)
    const one = await req('GET', `/api/fundraising/declarations/${listed.body.declarations[0].id}`, undefined, viewer)
    expect(one.body.declaration).toMatchObject({ version, coversFrom: '2022-04-06', email: 'ada@example.org', canManage: false })
    expect(one.body.declaration.gifts.map((g: { id: string }) => g.id)).toEqual([id])
    expect((await req('POST', `/api/fundraising/declarations/${listed.body.declarations[0].id}/end`, { reason: 'donor-cancelled' }, viewer)).status).toBe(403)
  })
})

describe('ending a declaration (G8)', () => {
  it('stops covering gifts from tomorrow at the earliest, keeps earlier ones covered, and tells the donor', async () => {
    const earlier = await give('grace@example.org', { firstName: 'Grace', scope: 'enduring' })
    const id = await declarationOf('grace@example.org')
    const before = await req('POST', `/api/fundraising/declarations/${id}/end`, { reason: 'donor-cancelled', endsOn: '2026-11-24' })
    expect(before.body.code).toBe('fundraising.declaration.ends-too-soon')
    const ended = await req('POST', `/api/fundraising/declarations/${id}/end`, { reason: 'donor-cancelled' })
    expect(ended.status, JSON.stringify(ended.body)).toBe(200)
    expect(ended.body.endsOn).toBe('2026-11-25')
    expect((await gift(earlier)).gift_aid).toBe('eligible')
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.declaration-ended' AND subject_id = ?", id)).toHaveLength(1)
    expect((await req('POST', `/api/fundraising/declarations/${id}/end`, { reason: 'not-a-taxpayer' })).body.code).toBe('fundraising.declaration.ended')
    expect((await gift(await give('grace@example.org'))).gift_aid).toBe('eligible')
    setClock(NOV_24 + 86_400_000) // not-policy: the next day
    expect(await gift(await give('grace@example.org'))).toMatchObject({ gift_aid: 'ineligible', gift_aid_reason: 'no-declaration' })
    setClock(NOV_24)
  })

  it('ends one entered in error where it began, so it covers nothing; only so may a single one end', async () => {
    const id = await give('ida@example.org', { firstName: 'Ida', scope: 'single' })
    const declaration = await declarationOf('ida@example.org')
    expect((await req('POST', `/api/fundraising/declarations/${declaration}/end`, { reason: 'donor-cancelled' })).body.code).toBe('fundraising.declaration.single')
    expect((await req('POST', `/api/fundraising/declarations/${declaration}/end`, { reason: 'entered-in-error' })).status).toBe(200)
    expect(await gift(id)).toEqual({ gift_aid: 'ineligible', gift_aid_reason: 'no-declaration', declaration_id: null })
  })

  it('is not ended as entered in error once a gift it covers has been claimed, which HMRC must be told of', async () => {
    const id = await give('jo@example.org', { firstName: 'Jo', scope: 'single' })
    const declaration = await declarationOf('jo@example.org')
    await rows("UPDATE fundraising_donations SET gift_aid = 'claimed' WHERE id = ?", id)
    const ended = await req('POST', `/api/fundraising/declarations/${declaration}/end`, { reason: 'entered-in-error' })
    expect(ended.body.code).toBe('fundraising.declaration.claimed')
    expect(await gift(id)).toMatchObject({ gift_aid: 'claimed', declaration_id: declaration })
  })
})

describe('a paper declaration (FR-24)', () => {
  it('covers the donor\'s earlier gifts from the day the form was signed, recorded by whoever entered it', async () => {
    const earlier = await give('charles@example.org')
    expect((await gift(earlier)).gift_aid).toBe('ineligible')
    const tomorrow = await req('POST', '/api/fundraising/declarations', { ...declarant({ firstName: 'Charles' }), email: 'charles@example.org', madeOn: '2026-11-25' })
    expect(tomorrow.body.code).toBe('fundraising.declaration.signed-later')
    const made = await req('POST', '/api/fundraising/declarations', { ...declarant({ firstName: 'Charles' }), email: 'charles@example.org', madeOn: '2026-11-01' })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const [row] = await rows<Record<string, unknown>>('SELECT kind, method, made_on, covers_from, recorded_by FROM fundraising_declarations WHERE id = ?', made.body.declarationId)
    expect(row).toEqual({ kind: 'enduring', method: 'paper', made_on: '2026-11-01', covers_from: '2022-04-06', recorded_by: officer.accountId })
    expect(await gift(earlier)).toEqual({ gift_aid: 'eligible', gift_aid_reason: null, declaration_id: made.body.declarationId })
  })

  it('refuses a paper form an officer enters for themselves, by their account or their own address', async () => {
    const own = person(['fundraising.declaration.manage'])
    await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, 'Gift Aid officer', 'self', ?)").bind(own.accountId, NOV_24).run()
    const mine = await req('POST', '/api/fundraising/declarations', { ...declarant({ firstName: 'Gift' }), accountId: own.accountId, madeOn: '2026-11-01' }, own)
    expect(mine.status).toBe(403)
    expect(mine.body.code ?? mine.body.data?.code).toBe('core.access.own-record')
    await env.DB.prepare("INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, 'officer@example.org', ?, 'self', ?)").bind(newId('aem'), own.accountId, NOV_24, NOV_24).run()
    const byAddress = await req('POST', '/api/fundraising/declarations', { ...declarant({ firstName: 'Gift' }), email: 'Officer@Example.org', madeOn: '2026-11-01' }, own)
    expect(byAddress.body.code ?? byAddress.body.data?.code).toBe('core.access.own-record')
    const forThem = await req('POST', '/api/fundraising/declarations', { ...declarant({ firstName: 'Gift' }), accountId: own.accountId, madeOn: '2026-11-01' })
    expect(forThem.status, JSON.stringify(forThem.body)).toBe(200)
  })

  const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF')
  async function upload(actor = officer): Promise<{ status: number, body: any }> {
    const headers = { 'content-type': 'application/octet-stream', 'host': 'test', 'x-test-actor': JSON.stringify(actor) }
    const response = await handle(new Request('http://test/api/fundraising/declarations/scans?name=form.pdf', { method: 'POST', headers, body: PDF }))
    return { status: response.status, body: await response.json() }
  }

  it('keeps the scan of the signed form with the declaration, for whoever uploaded it and only once', async () => {
    expect((await upload(viewer)).status).toBe(403)
    const { state, ...scan } = (await upload()).body
    expect(state).toBe('pending')
    await deliver()
    const form = { ...declarant({ firstName: 'Mary' }), email: 'mary@example.org', madeOn: '2026-11-20' }
    const other = person(['fundraising.declaration.manage'])
    expect((await req('POST', '/api/fundraising/declarations', { ...form, scan }, other)).status).toBe(404)
    const made = await req('POST', '/api/fundraising/declarations', { ...form, scan })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(made.body.declarationId).toBe(scan.declarationId)
    const shown = (await req('GET', `/api/fundraising/declarations/${made.body.declarationId}`, undefined, viewer)).body.declaration
    expect(shown.scan).toEqual({ name: 'form.pdf', state: 'ready', url: `/files/${scan.fileId}` })
    expect((await req('POST', '/api/fundraising/declarations', { ...form, scan })).status).toBe(404)
  })

  it('removes a scan whose form was never entered after a day', async () => {
    const scan = (await upload()).body
    setClock(NOV_24 + 2 * 86_400_000)
    await commit(unit => sweepRetention(unit))
    setClock(NOV_24)
    expect(await rows('SELECT state FROM core_files WHERE id = ?', scan.fileId)).toEqual([{ state: 'deleted' }])
  })
})

describe('a paper form taken with a recorded gift (FR-16, FR-24)', () => {
  const recorder = person(['fundraising.donation.record', 'fundraising.declaration.manage'])
  const clerk = person(['fundraising.donation.record'])
  const bank = newId('ppa')
  const form = (firstName: string, madeOn = '2026-11-20') => ({ ...declarant({ firstName, lastName: 'Hopper' }), madeOn })
  const record = (name: string, extra: Record<string, unknown>, actor = recorder) => req('POST', '/api/fundraising/donations', {
    amountMinor: 2000, howReceived: 'cheque', receivedOn: '2026-11-20', providerAccountId: bank, reference: 'CHQ 000777', name, ...extra,
  }, actor)

  beforeAll(async () => {
    await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_24, NOV_24).run()
  })

  it('refuses a paper form on its own for someone with no account or email address, which could cover no gift', async () => {
    const alone = await req('POST', '/api/fundraising/declarations', { ...declarant({ firstName: 'Grace' }), madeOn: '2026-11-01' })
    expect(alone.body.code).toBe('fundraising.declaration.no-donor')
  })

  it('covers the gift it came with, for a donor with no account or email, as a paper form entered by whoever recorded it', async () => {
    expect((await req('GET', '/api/fundraising/donations/record-options', undefined, recorder)).body.giftAid).toMatchObject({ version })
    expect((await req('GET', '/api/fundraising/donations/record-options', undefined, clerk)).body.giftAid).toBeNull()
    expect((await record('Grace Hopper', { declaration: form('Grace', '2026-11-25') })).body.code).toBe('fundraising.declaration.signed-later')
    const made = await record('Grace Hopper', { declaration: form('Grace') })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const settled = await gift(made.body.donationId)
    expect(settled).toMatchObject({ gift_aid: 'eligible', gift_aid_reason: null })
    expect(await rows('SELECT kind, method, donation_id, made_on, recorded_by, account_id, contact_email FROM fundraising_declarations WHERE id = ?', settled.declaration_id))
      .toEqual([{ kind: 'single', method: 'paper', donation_id: made.body.donationId, made_on: '2026-11-20', recorded_by: recorder.accountId, account_id: null, contact_email: null }])
  })

  it('takes a paper form only from someone who may enter declarations, and records nothing when refused', async () => {
    const refused = await record('Clerk Gift', { declaration: form('Clerk') }, clerk)
    expect(refused.status).toBe(403)
    expect(await rows("SELECT 1 FROM fundraising_donations WHERE donor_name = 'Clerk Gift'")).toEqual([])
    const plain = await record('Clerk Gift', {}, clerk)
    expect(plain.status, JSON.stringify(plain.body)).toBe(200)
    expect(await gift(plain.body.donationId)).toMatchObject({ gift_aid: 'ineligible', gift_aid_reason: 'no-declaration', declaration_id: null })
  })
})

describe('superseding (G7)', () => {
  it('makes a new declaration covering what the old one did, ends the old today and moves its gifts to the new', async () => {
    const id = await give('mary@example.org', { firstName: 'Mary', scope: 'enduring' })
    const old = await declarationOf('mary@example.org')
    const moved = await req('POST', `/api/fundraising/declarations/${old}/supersede`, declarant({ firstName: 'Mary', house: 'Flat 2' }))
    expect(moved.status, JSON.stringify(moved.body)).toBe(200)
    expect(await rows('SELECT ends_on, reason FROM fundraising_declaration_ends WHERE declaration_id = ?', old)).toEqual([{ ends_on: '2026-11-24', reason: 'superseded' }])
    const [made] = await rows<Record<string, unknown>>('SELECT house, covers_from, supersedes_id FROM fundraising_declarations WHERE id = ?', moved.body.declarationId)
    expect(made).toEqual({ house: 'Flat 2', covers_from: '2022-04-06', supersedes_id: old })
    expect((await gift(id)).declaration_id).toBe(moved.body.declarationId)
    expect((await req('POST', `/api/fundraising/declarations/${old}/supersede`, declarant())).body.code).toBe('fundraising.declaration.not-in-force')
    const record = await req('GET', `/api/fundraising/declarations/${old}`)
    expect(record.body.declaration).toMatchObject({ endReason: 'superseded', supersededById: moved.body.declarationId, canManage: true })
  })
})
