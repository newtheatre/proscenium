// A grant's funder chosen from Companies (part 2, Grant applications; FR-49): the form offers the
// companies, the application keeps the company with the funder's name, and an unknown one is refused.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import optionsGet from '../../server/api/fundraising/grants/options.get'
import listPost from '../../server/api/fundraising/grants/index.post'
import oneGet from '../../server/api/fundraising/grants/[id]/index.get'
import onePatch from '../../server/api/fundraising/grants/[id]/index.patch'
import companyGrants from '../../server/api/fundraising/companies/[id]/grants.get'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const handle = server({
  'GET /api/fundraising/grants/options': optionsGet,
  'POST /api/fundraising/grants': listPost,
  'GET /api/fundraising/grants/:id': oneGet,
  'PATCH /api/fundraising/grants/:id': onePatch,
  'GET /api/fundraising/companies/:id/grants': companyGrants,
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

let fund = ''
let writer = ''
const trust = 'cmp_trust'
beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising', 'companies']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  writer = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Ola Writer', 'invite', ?, ?)").bind(writer, NOV_29, NOV_29).run()
  await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', trust, 'Arts Trust')
})

const fields = (over: Record<string, unknown> = {}) => ({
  title: 'New lighting desk', funderName: 'Arts Trust', contactName: null, contactEmail: null,
  fundId: fund, productionId: null, leadId: writer, deadlineAt: null, funderCompanyId: trust, ...over,
})

describe('a grant funder from Companies', () => {
  it.skipIf(keptOff('companies'))('offers the companies on the form, and keeps the company chosen with the funder\'s name', async () => {
    expect((await req('GET', '/api/fundraising/grants/options')).body.companies).toContainEqual({ id: trust, title: 'Arts Trust' })
    const id = (await req('POST', '/api/fundraising/grants', fields())).body.grantId
    expect((await req('GET', `/api/fundraising/grants/${id}`)).body.grant).toMatchObject({ funderCompanyId: trust, funderName: 'Arts Trust' })
    expect((await req('PATCH', `/api/fundraising/grants/${id}`, fields({ funderCompanyId: null, funderName: 'A typed funder' }))).status).toBe(200)
    expect((await req('GET', `/api/fundraising/grants/${id}`)).body.grant).toMatchObject({ funderCompanyId: null, funderName: 'A typed funder' })
  })

  it.skipIf(keptOff('companies'))('lists the applications made to a company on its Grants tab', async () => {
    const id = (await req('POST', '/api/fundraising/grants', fields({ title: 'Studio seating' }))).body.grantId
    const listed = (await req('GET', `/api/fundraising/companies/${trust}/grants`)).body.grants
    expect(listed).toContainEqual(expect.objectContaining({ id, title: 'Studio seating', funderName: 'Arts Trust' }))
    expect((await req('GET', '/api/fundraising/companies/cmp_other/grants')).body.grants).toEqual([])
  })

  it('refuses a company that is not there', async () => {
    const refused = await req('POST', '/api/fundraising/grants', fields({ funderCompanyId: 'cmp_missing' }))
    expect(refused.status).toBe(404)
    expect(refused.body.fields).toEqual({ funderCompanyId: 'core.not-found' })
  })
})
