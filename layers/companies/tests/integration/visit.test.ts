// CO-20 (part 5): Your engagement lists what the contact owes, every date in time order and, only where
// the theatre maps the box office's report ability to the contact, the sales.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setAccessProvider, setClock } from '#kit'
import type { Actor } from '#kit'
import { call, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready } from '../../../box-office/tests/integration/stage'
import companiesPost from '../../server/api/companies/index.post'
import contactsPost from '../../server/api/companies/[id]/contacts.post'
import engagementsPost from '../../server/api/companies/[id]/engagements.post'
import visitGet from '../../server/api/companies/engagements/[id]/visit.get'
import peoplePost from '../../server/api/companies/engagements/[id]/people.post'

const app = server({
  'POST /api/companies': companiesPost,
  'POST /api/companies/:id/contacts': contactsPost,
  'POST /api/companies/:id/engagements': engagementsPost,
  'GET /api/companies/engagements/:id/visit': visitGet,
  'POST /api/companies/engagements/:id/people': peoplePost,
})

const admin = person(['companies.company.manage', 'companies.contact.manage', 'companies.engagement.manage'])
const HOUR = 3_600_000
const OWN = ['companies.engagement.view-own', 'companies.people.manage-own']

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

/** An agreed visiting engagement with one performance and a get-in call the morning of it. */
async function stage(name: string) {
  const contact = person([])
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Contact\', \'self\', 0, 0)', contact.accountId)
  const companyId = (await req(admin, 'POST', '/api/companies', { name })).body.companyId
  await req(admin, 'POST', `/api/companies/${companyId}/contacts`, { accountId: contact.accountId })
  const h = await house(10, { open: false })
  const engagementId = (await req(admin, 'POST', `/api/companies/${companyId}/engagements`, { kind: 'visiting', productionId: h.productionId })).body.engagementId
  await rows('UPDATE companies_engagements SET state = \'agreed\' WHERE id = ?', engagementId)
  const [show] = await rows<{ space_id: string, starts_at: number }>('SELECT space_id, starts_at FROM core_performances WHERE id = ?', h.performanceId) as [{ space_id: string, starts_at: number }]
  const getIn = show.starts_at - 10 * HOUR
  await rows('INSERT INTO companies_calls (id, engagement_id, kind, space_id, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, \'get-in\', ?, ?, ?, 0, 0)',
    newId('cpca'), engagementId, show.space_id, getIn, getIn + 4 * HOUR)
  return { contact, engagementId, showAt: show.starts_at, getIn, base: `/api/companies/engagements/${engagementId}` }
}

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  await setModule('companies', true)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'companies.contact-of': OWN }) })
})
afterAll(() => setAccessProvider(testAccess))

describe('Your engagement (CO-20)', () => {
  it('lists the call and the performance in time order, asks for people until some are added, and shows no sales', async () => {
    const s = await stage('Early Risers')
    const visit = await req(s.contact, 'GET', `${s.base}/visit`)
    expect(visit.status).toBe(200)
    expect(visit.body.toDo).toEqual([{ kind: 'add-people', count: 1, due: s.getIn }])
    expect(visit.body.dates.map((d: { kind: string, startsAt: number }) => [d.kind, d.startsAt])).toEqual([['call', s.getIn], ['performance', s.showAt]])
    expect(visit.body.dates[0]).toMatchObject({ title: 'Get-in', cancelled: false })
    expect(visit.body.sales).toBeNull()

    expect((await req(s.contact, 'POST', `${s.base}/people`, { name: 'Robin' })).status).toBe(200)
    expect((await req(s.contact, 'GET', `${s.base}/visit`)).body.toDo).toEqual([])
  })

  it('shows the sales once the theatre maps the report ability to the contact', async () => {
    const s = await stage('Open Books')
    setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'companies.contact-of': [...OWN, 'box-office.report.view'] }) })
    try {
      expect((await req(s.contact, 'GET', `${s.base}/visit`)).body.sales).toEqual({ sold: 0, grossMinor: 0, currency: 'GBP' })
    }
    finally {
      setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'companies.contact-of': OWN }) })
    }
  })

  it('refuses someone who is not the company\'s contact', async () => {
    const s = await stage('Closed Door')
    expect((await req(person([]), 'GET', `${s.base}/visit`)).status).toBe(403)
  })
})
