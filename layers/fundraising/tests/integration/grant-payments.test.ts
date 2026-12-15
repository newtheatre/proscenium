// Payments from a funder against an award (FR-50; GR5, M7): received through Payments' bank receipt
// service, crediting the award's fund's grant income with its production; more than the award needs
// confirming with a reason; never a donation and never Gift Aid.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import listPost from '../../server/api/fundraising/grants/index.post'
import oneGet from '../../server/api/fundraising/grants/[id]/index.get'
import onePatch from '../../server/api/fundraising/grants/[id]/index.patch'
import paymentPost from '../../server/api/fundraising/grants/[id]/payments.post'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const bank = 'ppa_grantbank'
const handle = server({
  'POST /api/fundraising/grants': listPost,
  'GET /api/fundraising/grants/:id': oneGet,
  'PATCH /api/fundraising/grants/:id': onePatch,
  'POST /api/fundraising/grants/:id/payments': paymentPost,
})
const treasurer = person(['fundraising.grant.manage'])

async function req<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor: treasurer, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const income = async (fundId: string) => (await rows<{ total: number, production: string | null }>(
  `SELECT coalesce(sum(e.amount_minor), 0) AS total, max(e.production_id) AS production FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id
    WHERE a.system_key = 'fundraising.grant-income' AND a.scope = ?`, fundId))[0]!

let fund = ''
let production = ''
let grant = ''
beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_29, NOV_29).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  production = newId('prd')
  await env.DB.prepare("INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, 'medea', 'Medea', 'own', 'published', 1, 1, 0, 0, ?)").bind(production, NOV_29).run()
  const writer = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Ola Writer', 'invite', ?, ?)").bind(writer, NOV_29, NOV_29).run()
  const made = await req('POST', '/api/fundraising/grants', {
    title: 'Medea set', funderName: 'Arts Trust', contactName: null, contactEmail: null, fundId: fund, productionId: production, leadId: writer, deadlineAt: null,
  })
  grant = made.body.grantId
})

const pay = (over: Record<string, unknown> = {}) => ({ receivedMinor: 60000, receivedOn: '2026-11-29', providerAccountId: bank, reference: 'ARTS TRUST 1', reason: null, confirm: false, ...over })

describe('FR-50: payments from a funder', () => {
  it('takes no payment before the award', async () => {
    expect((await req('POST', `/api/fundraising/grants/${grant}/payments`, pay())).body.code).toBe('fundraising.grant.not-awarded')
    await req('PATCH', `/api/fundraising/grants/${grant}`, { step: 'draft' })
    await req('PATCH', `/api/fundraising/grants/${grant}`, { step: 'submit', askedMinor: 100000, submittedOn: '2026-11-01' })
    await req('PATCH', `/api/fundraising/grants/${grant}`, { step: 'award', awardedMinor: 100000, decidedOn: '2026-11-20', conditions: 'The set only.' })
  })

  it('credits the fund\'s grant income for the production through the bank', async () => {
    const paid = await req('POST', `/api/fundraising/grants/${grant}/payments`, pay())
    expect(paid.status, JSON.stringify(paid.body)).toBe(200)
    expect(await income(fund)).toEqual({ total: -60000, production })
    const read = (await req('GET', `/api/fundraising/grants/${grant}`)).body
    expect(read.grant.receivedMinor).toBe(60000)
    expect(read.payments).toMatchObject([{ amountMinor: 60000 }])
    expect(await rows('SELECT 1 FROM fundraising_donations')).toHaveLength(0)
  })

  it('needs confirming with a reason to receive more than the award', async () => {
    const over = await req('POST', `/api/fundraising/grants/${grant}/payments`, pay({ receivedMinor: 50000, reference: 'ARTS TRUST 2' }))
    expect(over.body).toMatchObject({ code: 'fundraising.grant.over-award', detail: { awarded: '£1,000.00', received: '£1,100.00' } })
    expect((await req('POST', `/api/fundraising/grants/${grant}/payments`, pay({ receivedMinor: 50000, reference: 'ARTS TRUST 2', confirm: true }))).body.code).toBe('fundraising.grant.over-reason')
    expect((await req('POST', `/api/fundraising/grants/${grant}/payments`, pay({ receivedMinor: 50000, reference: 'ARTS TRUST 2', confirm: true, reason: 'They added a top-up.' }))).status).toBe(200)
    expect(await income(fund)).toMatchObject({ total: -110000 })
    // Nothing short, so closing needs no reason.
    expect((await req('PATCH', `/api/fundraising/grants/${grant}`, { step: 'close', reason: null })).status).toBe(200)
    const closed = await rows<{ payload: string }>("SELECT payload FROM core_events WHERE name = 'fundraising.grant.closed' AND payload LIKE ?", `%${grant}%`)
    expect(JSON.parse(closed[0]!.payload)).toMatchObject({ receivedMinor: 110000 })
    expect((await req('POST', `/api/fundraising/grants/${grant}/payments`, pay({ reference: 'ARTS TRUST 3' }))).body.code).toBe('fundraising.grant.not-awarded')
  })
})
