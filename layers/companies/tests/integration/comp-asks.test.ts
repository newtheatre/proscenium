// CO-49 (part 13, CT4, CT8, CT9): a live contact of a company with a live arrangement asks for complimentary
// tickets from My account, sees what is left of the allowance, and withdraws or cancels; nobody else may.
// CO-50: the approver's screen names the company and what it already has, and the contact is told the decision.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock } from '#kit'
import type { Actor } from '#kit'
import { listTerms } from '#modules/core'
import { call, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready, req as boReq } from '../../../box-office/tests/integration/stage'
import companiesPost from '../../server/api/companies/index.post'
import contactsPost from '../../server/api/companies/[id]/contacts.post'
import contactEndPost from '../../server/api/companies/[id]/contacts/[contact]/end.post'
import compsPut from '../../server/api/companies/[id]/comps.put'
import compsEndPost from '../../server/api/companies/[id]/comps/end.post'
import asksGet from '../../server/api/companies/[id]/comps/asks.get'
import asksPost from '../../server/api/companies/[id]/comps/asks.post'
import cancelPost from '../../server/api/companies/[id]/comps/asks/[request]/cancel.post'
import mineGet from '../../server/api/companies/mine.get'
import compsContact from '../../server/facts/comps-contact'

const app = server({
  'POST /api/companies': companiesPost,
  'POST /api/companies/:id/contacts': contactsPost,
  'POST /api/companies/:id/contacts/:contact/end': contactEndPost,
  'PUT /api/companies/:id/comps': compsPut,
  'POST /api/companies/:id/comps/end': compsEndPost,
  'GET /api/companies/:id/comps/asks': asksGet,
  'POST /api/companies/:id/comps/asks': asksPost,
  'POST /api/companies/:id/comps/asks/:request/cancel': cancelPost,
  'GET /api/companies/mine': mineGet,
})

const admin = person(['companies.company.manage', 'companies.contact.manage', 'companies.comps.manage'])
const approver = person(['box-office.comp.request', 'box-office.comp.approve'])
let press = ''
let k = 0

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

/** A company with one contact, whose account the test acts as. */
async function company(name: string): Promise<{ id: string, contactId: string, contact: Actor }> {
  const id = (await req<{ companyId: string }>(admin, 'POST', '/api/companies', { name })).body.companyId
  const added = await req<{ contactId: string }>(admin, 'POST', `/api/companies/${id}/contacts`, { email: `desk${++k}@courier.example`, name: 'Ana Lowe' })
  const [row] = await rows<{ account_id: string }>('SELECT account_id FROM companies_contacts WHERE id = ?', added.body.contactId)
  return { id, contactId: added.body.contactId, contact: person([], { accountId: row!.account_id, name: 'Ana Lowe' }) }
}

const setUp = (id: string, body: Record<string, unknown> = {}) =>
  req(admin, 'PUT', `/api/companies/${id}/comps`, { reasonTermId: press, places: 2, needsApproval: false, endsOn: '2027-07-31', ...body })
const holds = (actor: Actor, id: string) => inContext(() => compsContact(actor, { type: 'companies.company', id }))
const ask = (actor: Actor, id: string, performanceId: string, quantity = 1) =>
  req(actor, 'POST', `/api/companies/${id}/comps/asks`, { performanceId, quantity, name: 'Sam Reid', email: `sam${++k}@example.org` })

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  await setModule('companies', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true })
    await changeSetting(unit.view(), 'box-office.comps.needs-approval', true, { reason: 'test', confirm: true })
    await unit.commit()
  })
  press = (await inContext(() => listTerms('box-office.comp-reason'))).find(t => t.slug === 'press')!.id
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'companies.comps-contact': ['companies.comps.ask'] }) })
})
afterAll(() => setAccessProvider(testAccess))

describe('who may ask (CT1, CT4)', () => {
  it('is a live contact of a company with a live arrangement, and nobody else', async () => {
    const { id, contactId, contact } = await company('Review Hub')
    const stranger = person([])
    expect(await holds(contact, id)).toBe(false)
    await setUp(id, { endsOn: '2026-12-31' })
    expect(await holds(contact, id)).toBe(true)
    expect(await holds(stranger, id)).toBe(false)
    expect(await inContext(() => compsContact.holders!({ type: 'companies.company', id }))).toEqual([contact.accountId])
    expect((await req(stranger, 'GET', `/api/companies/${id}/comps/asks`)).status).toBe(403)

    setClock(Date.UTC(2027, 0, 1, 12))
    expect(await holds(contact, id)).toBe(false)
    setClock(NOV_16)

    await req(admin, 'POST', `/api/companies/${id}/comps/end`, {})
    expect(await holds(contact, id)).toBe(false)
    await setUp(id)
    expect(await holds(contact, id)).toBe(true)
    await req(admin, 'POST', `/api/companies/${id}/contacts/${contactId}/end`, {})
    expect(await holds(contact, id)).toBe(false)
  })
})

describe('asking from My account (CO-49, CT5, CT8, CT9)', () => {
  it('lists the company, offers what is left, issues within the allowance and waits beyond it', async () => {
    const h = await house(20)
    const { id, contact } = await company('Midlands Courier')
    await setUp(id, { places: 1, note: 'Ask a week ahead.' })
    expect((await req(contact, 'GET', '/api/companies/mine')).body.tickets).toEqual([{ companyId: id, company: 'Midlands Courier', places: 1, needsApproval: false, endsOn: '2027-07-31' }])

    const before = (await req(contact, 'GET', `/api/companies/${id}/comps/asks`)).body
    expect(before).toMatchObject({ company: 'Midlands Courier', places: 1, note: 'Ask a week ahead.', issuer: true, asks: [] })
    expect(before.offers.find((o: { productionId: string }) => o.productionId === h.productionId)).toMatchObject({ used: 0, left: 1 })

    expect((await ask(contact, id, h.performanceId)).body).toMatchObject({ issued: true })
    const beyond = await ask(contact, id, h.performanceId)
    expect(beyond.body).toMatchObject({ issued: false })
    const after = (await req(contact, 'GET', `/api/companies/${id}/comps/asks`)).body
    expect(after.offers.find((o: { productionId: string }) => o.productionId === h.productionId)).toMatchObject({ used: 2, left: 0 })
    expect(after.asks.map((a: { state: string }) => a.state).sort()).toEqual(['issued', 'requested'])
    expect(await rows('SELECT reason_term_id, company_name, company_allowance FROM box_office_comp_requests WHERE id = ?', beyond.body.requestId)).toEqual([{ reason_term_id: press, company_name: 'Midlands Courier', company_allowance: 1 }])

    // CO-50: the approver sees the company and what it already has.
    const waiting = (await boReq('GET', '/api/box-office/comps', undefined, approver)).body.waiting.find((r: { id: string }) => r.id === beyond.body.requestId)
    expect(waiting).toMatchObject({ company: 'Midlands Courier', companyAllowance: 1, companyUsed: 1 })

    const cancelled = await req(contact, 'POST', `/api/companies/${id}/comps/asks/${beyond.body.requestId}/cancel`, {})
    expect(cancelled.status).toBe(200)
    expect(await rows('SELECT state FROM box_office_comp_requests WHERE id = ?', beyond.body.requestId)).toEqual([{ state: 'withdrawn' }])
  })

  it('tells the contact when the box office approves or declines', async () => {
    const h = await house(20)
    const { id, contact } = await company('Arts Weekly')
    await setUp(id, { needsApproval: true })
    const one = (await ask(contact, id, h.performanceId)).body.requestId as string
    const two = (await ask(contact, id, h.performanceId)).body.requestId as string
    expect((await boReq('POST', `/api/box-office/comps/${one}/approve`, {}, approver)).status).toBe(200)
    expect((await boReq('POST', `/api/box-office/comps/${two}/decline`, {}, approver)).status).toBe(200)
    const told = await rows<{ type_key: string }>('SELECT type_key FROM core_notifications WHERE account_id = ? AND type_key LIKE \'box-office.%\' ORDER BY type_key', contact.accountId)
    expect(told.map(r => r.type_key)).toEqual(['box-office.company-comps-declined', 'box-office.company-comps-issued'])
  })

  it('offers and issues only performances on sale (CT8)', async () => {
    const draft = await house(20, { open: false })
    const { id, contact } = await company('Preview Post')
    await setUp(id)
    const offers = (await req(contact, 'GET', `/api/companies/${id}/comps/asks`)).body.offers as { productionId: string }[]
    expect(offers.map(o => o.productionId)).not.toContain(draft.productionId)
    expect((await ask(contact, id, draft.performanceId)).body).toMatchObject({ code: 'box-office.comp.not-on-sale' })
    expect(await rows('SELECT id FROM box_office_comp_requests WHERE performance_id = ?', draft.performanceId)).toEqual([])
  })

  it('refuses a company whose arrangement has ended', async () => {
    const h = await house(20)
    const { id, contact } = await company('Stage Notes')
    await setUp(id)
    await req(admin, 'POST', `/api/companies/${id}/comps/end`, {})
    expect((await ask(contact, id, h.performanceId)).status).toBe(403)
  })
})
