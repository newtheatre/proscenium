// Grant figures (FR-52): asked and awarded on their days by production and month, won over decided,
// received from the ledger alone, and a production's Grants tab.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import asked from '../../server/contributions/core.measure/grants-asked'
import awarded from '../../server/contributions/core.measure/grants-awarded'
import received from '../../server/contributions/core.measure/grants-received'
import won from '../../server/contributions/core.measure/grants-won'
import decided from '../../server/contributions/core.measure/grants-decided'
import listPost from '../../server/api/fundraising/grants/index.post'
import onePatch from '../../server/api/fundraising/grants/[id]/index.patch'
import paymentPost from '../../server/api/fundraising/grants/[id]/payments.post'
import productionGrants from '../../server/api/fundraising/productions/[id]/grants.get'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const bank = 'ppa_figuresbank'
const handle = server({
  'POST /api/fundraising/grants': listPost,
  'PATCH /api/fundraising/grants/:id': onePatch,
  'POST /api/fundraising/grants/:id/payments': paymentPost,
  'GET /api/fundraising/productions/:id/grants': productionGrants,
})
const lead = person(['fundraising.grant.manage'])

async function req<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor: lead, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const read = (m: { read?: (q: never) => unknown }, query: Record<string, unknown>) => inContext(() => m.read!({ from: '2026-11-01', to: '2026-11-30', by: [], ...query } as never))

let fund = ''
let writer = ''
let medea = ''
async function application(title: string, productionId: string | null, steps: Record<string, unknown>[]) {
  const id = (await req('POST', '/api/fundraising/grants', { title, funderName: 'Arts Trust', contactName: null, contactEmail: null, fundId: fund, productionId, leadId: writer, deadlineAt: null })).body.grantId
  for (const step of steps) expect((await req('PATCH', `/api/fundraising/grants/${id}`, step)).status).toBe(200)
  return id
}
const submit = (askedMinor: number, submittedOn: string) => [{ step: 'draft' }, { step: 'submit', askedMinor, submittedOn }]

beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_29, NOV_29).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  writer = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Ola Writer', 'invite', ?, ?)").bind(writer, NOV_29, NOV_29).run()
  medea = newId('prd')
  await env.DB.prepare("INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, 'medea', 'Medea', 'own', 'published', 1, 1, 0, 0, ?)").bind(medea, NOV_29).run()
  const won = await application('Medea set', medea, [...submit(100000, '2026-10-20'), { step: 'award', awardedMinor: 80000, decidedOn: '2026-11-10', conditions: 'The set.' }])
  await application('Roof', null, [...submit(50000, '2026-11-02'), { step: 'decline', decidedOn: '2026-11-20' }])
  await application('Seats', null, submit(30000, '2026-11-05'))
  await application('Lights', null, [{ step: 'draft' }])
  expect((await req('POST', `/api/fundraising/grants/${won}/payments`, { receivedMinor: 40000, receivedOn: '2026-11-25', providerAccountId: bank, reference: 'AT 1', reason: null, confirm: false })).status).toBe(200)
})

describe('FR-52: grant figures', () => {
  it('counts what was asked on the day it was submitted, by month and production', async () => {
    expect(await read(asked, {})).toEqual({ rows: [{ keys: {}, value: 80000, currency: 'GBP' }] })
    expect(await read(asked, { from: '2026-10-01', by: ['month'] })).toMatchObject({ rows: [{ keys: { month: '2026-10' }, value: 100000 }, { keys: { month: '2026-11' }, value: 80000 }] })
    expect(await read(asked, { from: '2026-10-01', scope: { production: medea } })).toMatchObject({ rows: [{ value: 100000 }] })
    expect(await read(asked, { scope: { venue: 'ven_x' } })).toBe('unsupported')
  })

  it('counts awards, wins and decisions on the day decided', async () => {
    expect(await read(awarded, { by: ['production'] })).toEqual({ rows: [{ keys: { production: medea }, value: 80000, currency: 'GBP' }] })
    expect(await read(won, {})).toEqual({ rows: [{ keys: {}, value: 1 }] })
    expect(await read(decided, {})).toEqual({ rows: [{ keys: {}, value: 2 }] })
  })

  it('reads what was received from the ledger, for a production or all', async () => {
    expect(await read(received, {})).toEqual({ rows: [{ keys: {}, value: 40000, currency: 'GBP' }] })
    expect(await read(received, { scope: { production: medea } })).toEqual({ rows: [{ keys: {}, value: 40000, currency: 'GBP' }] })
    expect(await read(received, { from: '2026-11-26' })).toEqual({ rows: [] })
  })

  it('lists a production\'s applications for its Grants tab', async () => {
    expect((await req('GET', `/api/fundraising/productions/${medea}/grants`)).body.grants).toMatchObject([{ title: 'Medea set', awardedMinor: 80000, receivedMinor: 40000 }])
  })
})
