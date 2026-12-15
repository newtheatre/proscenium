// FE-26, FE-39: a festival act's engagement shows the act's slots and the visitor
// information, through Companies' engagement panel; an engagement outside a festival shows nothing.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, keptOff, person, server, setModule } from '../../../../tests/integration/helpers'
import companiesPost from '../../../companies/server/api/companies/index.post'
import engagementsPost from '../../../companies/server/api/companies/[id]/engagements.post'
import panelsGet from '../../../companies/server/api/companies/engagements/[id]/panels.get'
import { director, production, req, season, showing, space, withDays } from './stage'

const companies = server({
  'POST /api/companies': companiesPost,
  'POST /api/companies/:id/engagements': engagementsPost,
  'GET /api/companies/engagements/:id/panels': panelsGet,
})
const admin = person(['companies.company.manage', 'companies.engagement.manage'])

async function ask<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(companies, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function engagement(productionId: string): Promise<string> {
  const companyId = (await ask(admin, 'POST', '/api/companies', { name: `Act ${newId('act').slice(-6)}` })).body.companyId
  const opened = await ask(admin, 'POST', `/api/companies/${companyId}/engagements`, { kind: 'act', productionId })
  expect(opened.status, JSON.stringify(opened.body)).toBe(200)
  return opened.body.engagementId
}

beforeAll(async () => {
  for (const id of ['finance', 'payments', 'companies']) await setModule(id, true)
})

describe('the festival on an act\'s engagement (FE-26)', () => {
  it.skipIf(keptOff('companies'))('gives the act\'s slots in order and the visitor information, and leaves the festival\'s days to the timetable (FE-39)', async () => {
    const f = await withDays(['2027-06-11', '2027-06-12'])
    await req(director, 'PATCH', `/api/festival/festivals/${f.id}`, { info: 'Parking is behind the hall.' })
    const act = await production(f.seasonId, { title: 'The Juggling Few' })
    const place = await space('Marquee')
    const late = Date.UTC(2027, 5, 12, 18)
    const early = Date.UTC(2027, 5, 11, 14)
    await showing(act.id, place, { startsAt: late, endsAt: late + 3_600_000, day: '2027-06-12' })
    await showing(act.id, place, { startsAt: early, endsAt: early + 3_600_000, day: '2027-06-11', state: 'cancelled' })

    const res = await ask(admin, 'GET', `/api/companies/engagements/${await engagement(act.id)}/panels`)
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    const [panel] = res.body.panels
    expect(panel).toMatchObject({ id: 'festival.information', label: 'festival.information.title', component: 'FestivalEngagementInformation' })
    expect(panel.data).toMatchObject({ announced: false, info: 'Parking is behind the hall.', map: null })
    expect(panel.data).not.toHaveProperty('days')
    expect(panel.data.slots.map((s: { startsAt: number, cancelled: boolean }) => [s.startsAt, s.cancelled])).toEqual([[early, true], [late, false]])
  })

  it.skipIf(keptOff('companies'))('shows nothing on an engagement outside a festival, and refuses someone who may not see it', async () => {
    const plain = await production((await season()).id)
    const id = await engagement(plain.id)
    expect((await ask(admin, 'GET', `/api/companies/engagements/${id}/panels`)).body).toEqual({ panels: [] })
    expect((await ask(person([]), 'GET', `/api/companies/engagements/${id}/panels`)).status).toBe(403)
  })
})
