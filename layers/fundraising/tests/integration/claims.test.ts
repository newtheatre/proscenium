// Gift Aid claims (C7, C8, FR-25 to FR-28; rules C1 to C5, M2, M3): one claim at a time, gathered up to
// a day; ready only while its gifts are unchanged; a second person submits and records payment; the
// schedule; the warning before a claim deadline.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { call, inContext, person, rows, saveKey, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import listGet from '../../server/api/fundraising/claims/index.get'
import startPost from '../../server/api/fundraising/claims/index.post'
import oneGet from '../../server/api/fundraising/claims/[id]/index.get'
import stepPost from '../../server/api/fundraising/claims/[id]/step.post'
import submitPost from '../../server/api/fundraising/claims/[id]/submit.post'
import paidPost from '../../server/api/fundraising/claims/[id]/paid.post'
import scheduleGet from '../../server/api/fundraising/claims/[id]/schedule.get'
import deadlineCheck from '../../server/contributions/core.health-check/claim-deadline'
import deadlineTask from '../../server/tasks/claim-deadline'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const handle = server({
  'GET /api/fundraising/claims': listGet,
  'POST /api/fundraising/claims': startPost,
  'GET /api/fundraising/claims/:id': oneGet,
  'POST /api/fundraising/claims/:id/step': stepPost,
  'POST /api/fundraising/claims/:id/submit': submitPost,
  'POST /api/fundraising/claims/:id/paid': paidPost,
  'GET /api/fundraising/claims/:id/schedule': scheduleGet,
})
const officer = person(['fundraising.claim.prepare'])
const treasurer = person(['fundraising.claim.prepare', 'fundraising.claim.submit'])
type Who = ReturnType<typeof person>
const bank = 'ppa_bank'

async function req<T = any>(method: string, path: string, body?: unknown, actor: Who = officer): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  const text = await response.text()
  return { status: response.status, body: (response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text) as T }
}

async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}

let fund = ''
let wording = ''
let reference = 2000 // not-policy: a test's first gift reference

async function declaration(firstName: string, lastName: string): Promise<string> {
  const id = newId('gdc')
  await env.DB.prepare("INSERT INTO fundraising_declarations (id, contact_email, title, first_name, last_name, house, postcode, kind, covers_from, made_on, method, wording_version_id, created_at) VALUES (?, ?, 'Dr', ?, ?, '12', 'NG7 2RD', 'enduring', '2022-04-06', '2026-09-01', 'online', ?, ?)")
    .bind(id, `${firstName.toLowerCase()}@example.org`, firstName, lastName, wording, NOV_24).run()
  return id
}

async function gift(amountMinor: number, receivedOn: string, declarationId: string | null): Promise<string> {
  const id = newId('gdn')
  reference += 1
  await env.DB.prepare("INSERT INTO fundraising_donations (id, reference, contact_email, amount_minor, currency, fund_id, channel, state, received_on, gift_aid, gift_aid_reason, declaration_id, created_at, updated_at) VALUES (?, ?, 'donor@example.org', ?, 'GBP', ?, 'online', 'received', ?, ?, ?, ?, ?, ?)")
    .bind(id, `G-${reference}`, amountMinor, fund, receivedOn, declarationId ? 'eligible' : 'ineligible', declarationId ? null : 'no-declaration', declarationId, NOV_24, NOV_24).run()
  return id
}

// A real account with a role holding claim.prepare, so holdersOf finds it.
async function preparer(): Promise<string> {
  const accountId = newId('acc')
  const roleId = newId('rol')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Gift Aid officer\', \'self\', ?, ?)').bind(accountId, NOV_24, NOV_24).run()
  await env.DB.prepare('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, \'gift-aid-officer\', \'Gift Aid officer\', 0, 1, 0, \'none\', ?)').bind(roleId, NOV_24).run()
  await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, \'fundraising.claim.prepare\')').bind(roleId).run()
  await env.DB.prepare('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', ?, \'acc_testgranter\', ?)').bind(newId('gra'), accountId, roleId, NOV_24 - 1000, NOV_24 - 1000).run()
  return accountId
}

const status = async (id: string) => (await rows<{ gift_aid: string }>('SELECT gift_aid FROM fundraising_donations WHERE id = ?', id))[0]!.gift_aid
const balance = async (key: string, scope?: string) => (await rows<{ total: number }>(
  "SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = ? AND coalesce(a.scope, '') = ?", key, scope ?? ''))[0]!.total
const PREPARING = ['refresh', 'ready', 'reopen', 'cancel']
const step = (id: string, name: string, actor: Who = officer, body?: unknown) => PREPARING.includes(name)
  ? req('POST', `/api/fundraising/claims/${id}/step`, { step: name }, actor)
  : req('POST', `/api/fundraising/claims/${id}/${name}`, body, actor)

let ada = ''
let big = ''
let later = ''
let claimId = ''

beforeAll(async () => {
  setClock(NOV_24)
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_24, NOV_24).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  await commit(async (unit) => {
    await changeSetting(unit, 'fundraising.gift-aid.charity-name', 'New Theatre Trust', { confirm: true })
    await changeSetting(unit, 'fundraising.gift-aid.hmrc-reference', 'AB12345', { confirm: true })
  })
  await commit(unit => changeSetting(unit, 'fundraising.gift-aid.enabled', true, { confirm: true }))
  wording = (await inContext(() => currentPolicyVersion('gift-aid')))!.id
  ada = await declaration('Ada', 'Lovelace')
  big = await gift(5000, '2026-10-01', ada)
  await gift(1000, '2026-10-02', ada)
  await gift(1000, '2026-10-03', ada)
  later = await gift(5000, '2026-11-20', ada)
  await gift(3000, '2026-10-04', null)
})

describe('preparing a claim (FR-25, C1 to C4)', () => {
  it('gathers eligible gifts up to the day, small ones on one row, and only one claim at a time', async () => {
    const started = await req('POST', '/api/fundraising/claims', { upTo: '2026-11-01' })
    expect(started.status, JSON.stringify(started.body)).toBe(200)
    claimId = started.body.claimId
    const one = await req('GET', `/api/fundraising/claims/${claimId}`)
    expect(one.body.claim).toMatchObject({ number: 1, state: 'draft', lineCount: 2, donationsMinor: 7000, claimedMinor: 1750, ratePercent: 25 })
    expect(one.body.schedule.rows.map((r: { aggregated: boolean, amountMinor: number, lastName: string | null }) => [r.aggregated, r.amountMinor, r.lastName])).toEqual([[false, 5000, 'Lovelace'], [true, 2000, null]])
    expect(one.body.schedule.earliest).toBe('2026-10-01')
    const second = await req('POST', '/api/fundraising/claims', { upTo: '2026-11-01' })
    expect([second.status, second.body.code]).toEqual([409, 'fundraising.claim.one-open'])
    const listed = await req('GET', '/api/fundraising/claims')
    expect(listed.body.ineligible).toEqual([{ reason: 'no-declaration', count: 1 }])
    expect(listed.body.eligible.count).toBe(1)
  })

  it('refuses to make ready a claim whose gifts changed, until it is refreshed', async () => {
    await env.DB.prepare('UPDATE fundraising_donations SET refunded_minor = 1000 WHERE id = ?').bind(big).run()
    const stale = await step(claimId, 'ready')
    expect([stale.status, stale.body.code]).toEqual([409, 'fundraising.claim.stale'])
    expect((await step(claimId, 'refresh')).status).toBe(200)
    expect((await step(claimId, 'ready')).status).toBe(200)
    expect((await req('GET', `/api/fundraising/claims/${claimId}`)).body.claim).toMatchObject({ state: 'ready', donationsMinor: 6000, claimedMinor: 1500 })
  })
})

describe('submitting and payment (FR-26, FR-27, C5, M2, M3)', () => {
  it('downloads the schedule as HMRC columns, audited with no personal detail', async () => {
    const csv = await req<string>('GET', `/api/fundraising/claims/${claimId}/schedule`)
    expect(csv.status).toBe(200)
    expect(csv.body.split('\r\n').slice(1, 3)).toEqual(['Dr,Ada,Lovelace,12,NG7 2RD,,,01/10/26,40.00', ',,,,,Aggregated donations,,03/10/26,20.00'])
    const audit = await rows<{ detail: string }>("SELECT detail FROM core_audit WHERE action = 'export' AND record_id = ?", claimId)
    expect(audit).toHaveLength(1)
    expect(audit[0]!.detail).not.toMatch(/Lovelace|NG7/)
  })

  it('is recorded as submitted only by someone other than who made it ready; the gifts are claimed and the Gift Aid owed', async () => {
    expect((await step(claimId, 'submit', officer, { hmrcReference: 'CHAR-123', submittedOn: '2026-11-24' })).status).toBe(403)
    expect((await step(claimId, 'reopen', treasurer)).status).toBe(200)
    expect((await step(claimId, 'ready', treasurer)).status).toBe(200)
    const same = await step(claimId, 'submit', treasurer, { hmrcReference: 'CHAR-123', submittedOn: '2026-11-24' })
    expect([same.status, same.body.code]).toEqual([403, 'fundraising.claim.same-person'])
    expect((await step(claimId, 'reopen')).status).toBe(200)
    expect((await step(claimId, 'ready')).status).toBe(200)
    const done = await step(claimId, 'submit', treasurer, { hmrcReference: 'CHAR-123', submittedOn: '2026-11-24' })
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(await status(big)).toBe('claimed')
    expect(await status(later)).toBe('eligible')
    expect(await balance('fundraising.gift-aid-receivable')).toBe(1500)
    expect(await balance('fundraising.gift-aid', fund)).toBe(-1500)
  })

  it('records HMRC payment into the bank, a shortfall needing its reason', async () => {
    const pay = { paidMinor: 1400, paidOn: '2026-11-24', providerAccountId: bank, reference: 'HMRC GIFT AID' }
    const noReason = await step(claimId, 'paid', treasurer, pay)
    expect([noReason.status, noReason.body.code]).toEqual([422, 'fundraising.claim.reason-needed'])
    const paid = await step(claimId, 'paid', treasurer, { ...pay, reason: 'One gift disallowed' })
    expect(paid.status, JSON.stringify(paid.body)).toBe(200)
    expect(await balance('fundraising.gift-aid-receivable')).toBe(0)
    expect(await balance('fundraising.gift-aid', fund)).toBe(-1400)
    expect((await req('GET', `/api/fundraising/claims/${claimId}`)).body.claim).toMatchObject({ state: 'paid', paidMinor: 1400, note: 'One gift disallowed' })
  })
})

describe('later claims (FR-28)', () => {
  it('adjusts a claimed gift refunded since in the next claim, and marks it adjusted', async () => {
    await env.DB.prepare('UPDATE fundraising_donations SET refunded_minor = 3000 WHERE id = ?').bind(big).run()
    const next = (await req('POST', '/api/fundraising/claims', { upTo: '2026-11-24' })).body.claimId
    const one = await req('GET', `/api/fundraising/claims/${next}`)
    expect(one.body.claim).toMatchObject({ number: 2, lineCount: 1, donationsMinor: 3000, claimedMinor: 750 })
    expect(one.body.schedule.adjustment).toEqual({ count: 1, taxMinor: 500 })
    expect((await step(next, 'ready')).status).toBe(200)
    expect((await step(next, 'submit', treasurer, { hmrcReference: 'CHAR-124', submittedOn: '2026-11-24' })).status).toBe(200)
    expect(await status(big)).toBe('adjusted')
    expect(await status(later)).toBe('claimed')
  })

  it('cancelling a claim frees its gifts for the next', async () => {
    const fresh = await gift(2500, '2026-11-21', ada)
    const third = (await req('POST', '/api/fundraising/claims', { upTo: '2026-11-24' })).body.claimId
    expect((await step(third, 'cancel')).status).toBe(200)
    const fourth = await req('POST', '/api/fundraising/claims', { upTo: '2026-11-24' })
    expect(fourth.status).toBe(200)
    expect((await req('GET', `/api/fundraising/claims/${fourth.body.claimId}`)).body.schedule.rows.map((r: { donationId: string }) => r.donationId)).toEqual([fresh])
  })

  it('adjusts a gift again when more is refunded after its adjustment was claimed (fundraising review 3)', async () => {
    await env.DB.prepare('UPDATE fundraising_donations SET refunded_minor = 5000 WHERE id = ?').bind(big).run()
    const open = (await rows<{ id: string }>("SELECT id FROM fundraising_claims WHERE state = 'draft'"))[0]!.id
    expect((await step(open, 'refresh')).status).toBe(200)
    expect(await rows('SELECT kind, amount_minor, tax_minor FROM fundraising_claim_lines WHERE claim_id = ? AND donation_id = ?', open, big)).toEqual([{ kind: 'adjustment', amount_minor: -2000, tax_minor: -500 }])
    expect((await step(open, 'ready')).status).toBe(200)
    const done = await step(open, 'submit', treasurer, { hmrcReference: 'CHAR-125', submittedOn: '2026-11-24' })
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(await status(big)).toBe('adjusted')
    const again = (await req('POST', '/api/fundraising/claims', { upTo: '2026-11-24' })).body.claimId
    expect(await rows('SELECT 1 FROM fundraising_claim_lines WHERE claim_id = ? AND donation_id = ?', again, big)).toEqual([])
  })
})

describe('the claim deadline (FR-29, C6)', () => {
  it('warns once an eligible gift is within the warning of four years after its accounting year', async () => {
    expect((await inContext(() => deadlineCheck.check())).state).toBe('ok')
    await gift(4000, '2022-09-01', ada)
    expect((await inContext(() => deadlineCheck.check())).state).toBe('ok')
    await commit(unit => changeSetting(unit, 'fundraising.gift-aid.deadline-warning', '365d'))
    const near = await inContext(() => deadlineCheck.check())
    expect(near).toMatchObject({ state: 'warning' })
    expect(near.sentence).toBe('One gift with Gift Aid must be claimed by 31 July 2027, or HMRC will not pay it.')
  })

  it('leaves a gift past its deadline out of a claim, and the weekly task marks it too late (G1)', async () => {
    const late = await gift(5000, '2022-03-01', ada)
    const [open] = await rows<{ id: string }>("SELECT id FROM fundraising_claims WHERE state = 'draft'")
    expect((await step(open!.id, 'refresh')).status).toBe(200)
    const gathered = (await req('GET', `/api/fundraising/claims/${open!.id}`)).body.schedule.rows.map((r: { donationId: string }) => r.donationId)
    expect(gathered).not.toContain(late)
    expect((await inContext(() => deadlineCheck.check())).sentence).toBe('One gift with Gift Aid must be claimed by 31 July 2027, or HMRC will not pay it.')
    await commit(unit => deadlineTask(unit))
    expect(await rows('SELECT gift_aid, gift_aid_reason FROM fundraising_donations WHERE id = ?', late)).toEqual([{ gift_aid: 'ineligible', gift_aid_reason: 'too-late' }])
  })

  it('emails those who prepare claims once a week while a gift is near its deadline', async () => {
    const holder = await preparer()
    setAccessProvider({ ...testAccess, grants: async actor => (actor.accountId === holder ? [{ ability: 'fundraising.claim.prepare', via: 'role' }] : actor.grants ?? []) as never })
    try {
      await commit(unit => deadlineTask(unit))
      await commit(unit => deadlineTask(unit))
    }
    finally {
      setAccessProvider(testAccess)
    }
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.claim-deadline-near' AND account_id = ?", holder)).toHaveLength(1)
  })
})
