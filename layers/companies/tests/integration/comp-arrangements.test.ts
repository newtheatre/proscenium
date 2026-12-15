// Complimentary tickets arrangements, CO-47 (part 13, rules CT1 to CT3 and CT10): staff with
// companies.comps.manage give a company an allowance and an end date, and are told when one ends soon.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { addDays } from '#kit/clock'
import type { Actor } from '#kit'
import { listTerms } from '#modules/core'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import companiesPost from '../../server/api/companies/index.post'
import archivePost from '../../server/api/companies/[id]/archive.post'
import compsGet from '../../server/api/companies/[id]/comps.get'
import compsPut from '../../server/api/companies/[id]/comps.put'
import compsEndPost from '../../server/api/companies/[id]/comps/end.post'
import endingGet from '../../server/api/companies/comps/ending.get'
import endingCount from '../../server/contributions/core.count/comps-ending'

const app = server({
  'POST /api/companies': companiesPost,
  'POST /api/companies/:id/archive': archivePost,
  'GET /api/companies/:id/comps': compsGet,
  'PUT /api/companies/:id/comps': compsPut,
  'POST /api/companies/:id/comps/end': compsEndPost,
  'GET /api/companies/comps/ending': endingGet,
})

const admin = person(['companies.company.manage', 'companies.contact.manage', 'companies.comps.manage'])
const viewer = person(['companies.company.view'])
const NOW = Date.UTC(2026, 11, 5, 12)
const DAY = 86_400_000
let press = ''

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function company(name: string): Promise<string> {
  return (await req<{ companyId: string }>(admin, 'POST', '/api/companies', { name })).body.companyId
}

const setUp = (id: string, body: Record<string, unknown> = {}) =>
  req(admin, 'PUT', `/api/companies/${id}/comps`, { reasonTermId: press, places: 2, needsApproval: false, endsOn: '2027-07-31', ...body })

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'companies', 'box-office']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await changeSetting(unit.view(), 'core.organisation.year-end', '07-31', { reason: 'test', confirm: true })
    await unit.commit()
  })
  press = (await inContext(() => listTerms('box-office.comp-reason'))).find(t => t.slug === 'press')!.id
})

describe('setting up an arrangement (CO-47, CT2, CT3)', () => {
  it('starts off, offering the default allowance and the next year end', async () => {
    const id = await company('Midlands Courier')
    const seen = await req(admin, 'GET', `/api/companies/${id}/comps`)
    expect(seen.status).toBe(200)
    expect(seen.body).toMatchObject({ arrangement: null, canManage: true, defaults: { places: 2, endsOn: '2027-07-31' } })
    expect((await req(viewer, 'GET', `/api/companies/${id}/comps`)).body.canManage).toBe(false)
  })

  it('is set up, changed and ended only with companies.comps.manage', async () => {
    const id = await company('Arts Weekly')
    expect((await req(viewer, 'PUT', `/api/companies/${id}/comps`, { reasonTermId: press, places: 2, needsApproval: false, endsOn: null })).status).toBe(403)
    expect((await setUp(id, { note: 'Ask a week ahead.' })).status).toBe(200)
    expect((await req(viewer, 'GET', `/api/companies/${id}/comps`)).body.arrangement).toMatchObject({ reason: 'Press', places: 2, needsApproval: false, endsOn: '2027-07-31', note: 'Ask a week ahead.', live: true })

    expect((await setUp(id, { places: 4, needsApproval: true, endsOn: null, note: '' })).status).toBe(200)
    expect((await req(admin, 'GET', `/api/companies/${id}/comps`)).body.arrangement).toMatchObject({ places: 4, needsApproval: true, endsOn: null, note: null, live: true })
    expect(await rows('SELECT count(*) AS n FROM companies_comp_arrangements WHERE company_id = ?', id)).toEqual([{ n: 1 }])

    expect((await req(viewer, 'POST', `/api/companies/${id}/comps/end`, {})).status).toBe(403)
    expect((await req(admin, 'POST', `/api/companies/${id}/comps/end`, {})).status).toBe(200)
    expect((await req(admin, 'GET', `/api/companies/${id}/comps`)).body.arrangement).toMatchObject({ live: false })
    expect((await req(admin, 'POST', `/api/companies/${id}/comps/end`, {})).status).toBe(409)

    expect((await setUp(id)).status).toBe(200)
    expect((await req(admin, 'GET', `/api/companies/${id}/comps`)).body.arrangement).toMatchObject({ places: 2, live: true, endedAt: null })
  })

  it('refuses an end date already past, a reason off the list and an archived company', async () => {
    const id = await company('Stage Notes')
    expect((await setUp(id, { endsOn: '2026-12-04' })).body).toMatchObject({ code: 'companies.comps.past-end', fields: { endsOn: 'invalid' } })
    expect((await setUp(id, { reasonTermId: 'term_nope' })).body).toMatchObject({ code: 'companies.comps.bad-reason' })
    await req(admin, 'POST', `/api/companies/${id}/archive`, {})
    expect((await setUp(id)).status).toBe(409)
  })
})

describe('arrangements ending soon (CT10)', () => {
  it('are counted and listed for those who manage them, within the reminder window', async () => {
    const soon = await company('Ending Soon Gazette')
    await setUp(soon, { endsOn: new Date(NOW + 20 * DAY).toISOString().slice(0, 10) })
    const later = await company('Ending Later Review')
    await setUp(later, { endsOn: '2027-07-31' })

    const listed = (await req(admin, 'GET', '/api/companies/comps/ending')).body.ending as { companyId: string }[]
    expect(listed.map(r => r.companyId)).toContain(soon)
    expect(listed.map(r => r.companyId)).not.toContain(later)
    expect(await inContext(() => endingCount.value(admin))).toBe(listed.length)
    expect(await inContext(() => endingCount.value(viewer))).toBe(0)
    expect((await req(viewer, 'GET', '/api/companies/comps/ending')).status).toBe(403)
    // The window's last day is in it, the next is not (30 days by default).
    const today = new Date(NOW).toISOString().slice(0, 10)
    const last = await company('Last Day Listings')
    await setUp(last, { endsOn: addDays(today, 30) })
    const after = await company('Day After Digest')
    await setUp(after, { endsOn: addDays(today, 31) })
    const edge = ((await req(admin, 'GET', '/api/companies/comps/ending')).body.ending as { companyId: string }[]).map(r => r.companyId)
    expect(edge).toContain(last)
    expect(edge).not.toContain(after)
  })
})
