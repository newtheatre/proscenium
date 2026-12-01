// PD-35: a visiting company's engagement shows its production's tasks and submitted show reports,
// through Companies' engagement panel; a production with neither shows no panel.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import type { Actor } from '#kit'
import { call, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import schedulePerformance from '../../../core/server/api/core/performances/[id]/schedule.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import companiesPost from '../../../companies/server/api/companies/index.post'
import engagementsPost from '../../../companies/server/api/companies/[id]/engagements.post'
import panelsGet from '../../../companies/server/api/companies/engagements/[id]/panels.get'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/performances/:id/schedule': schedulePerformance,
  'POST /api/core/venues': createVenue,
  'POST /api/companies': companiesPost,
  'POST /api/companies/:id/engagements': engagementsPost,
  'GET /api/companies/engagements/:id/panels': panelsGet,
})
const admin = person(['core.production.create', 'core.performance.schedule', 'core.venue.manage', 'companies.company.manage', 'companies.engagement.manage'])
const NOW = Date.UTC(2027, 1, 1, 12)
const NIGHT = Date.UTC(2027, 1, 10, 19) // not-policy: a test's fixed evening
let n = 0

async function ask<T = any>(method: string, path: string, body?: unknown, actor: Actor = admin): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function production(): Promise<string> {
  return (await ask('POST', '/api/core/productions', { title: `Visiting ${++n}`, kind: 'visiting' })).body.id
}

async function performance(productionId: string, startsAt: number): Promise<string> {
  const venue = await ask('POST', '/api/core/venues', { name: `Panel venue ${++n}` })
  const made = await ask('POST', `/api/core/productions/${productionId}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt, endsAt: startsAt + 7_200_000, capacity: 100 })
  expect((await ask('POST', `/api/core/performances/${made.body.id}/schedule`, {})).status).toBe(200)
  return made.body.id
}

async function engagement(productionId: string): Promise<string> {
  const companyId = (await ask('POST', '/api/companies', { name: `Company ${newId('co').slice(-6)}` })).body.companyId
  const opened = await ask('POST', `/api/companies/${companyId}/engagements`, { kind: 'visiting', productionId })
  expect(opened.status, JSON.stringify(opened.body)).toBe(200)
  return opened.body.engagementId
}

const task = (productionId: string, title: string, dueOn: string | null, state = 'open') =>
  rows('INSERT INTO productions_tasks (id, production_id, kind, title, due_on, state, not_needed_reason, sort, created_at) VALUES (?, ?, \'task\', ?, ?, ?, ?, 0, ?)', newId('ptsk'), productionId, title, dueOn, state, state === 'not-needed' ? 'Not this time' : null, nowMs())
const report = (performanceId: string, productionId: string, state: string, summary: string) =>
  rows('INSERT INTO productions_show_reports (id, performance_id, production_id, state, summary, submitted_at, snapshot, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)', newId('pshr'), performanceId, productionId, state, summary, ...(state === 'submitted' ? [NIGHT + 10_800_000, '{}'] : [null, null]))

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'companies', 'productions']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
})

describe('the production on a company\'s engagement (PD-35)', () => {
  it.skipIf(keptOff('companies'))('gives the production\'s tasks in due order and its submitted show reports', async () => {
    const p = await production()
    const played = await performance(p, NIGHT)
    const next = await performance(p, NIGHT + 86_400_000)
    await task(p, 'Send the get-in plan', '2027-01-20')
    await task(p, 'Confirm the crew', '2027-02-05')
    await task(p, 'Book a dog', '2027-02-06', 'not-needed')
    await report(played, p, 'submitted', 'A good house.')
    await report(next, p, 'draft', 'Not yet')

    const res = await ask('GET', `/api/companies/engagements/${await engagement(p)}/panels`)
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    const panel = res.body.panels.find((x: { id: string }) => x.id === 'productions.work')
    expect(panel).toMatchObject({ label: 'productions.engagement.title', component: 'ProductionsEngagementWork' })
    expect(panel.data.tasks.map((t: { title: string, overdue: boolean }) => [t.title, t.overdue])).toEqual([['Send the get-in plan', true], ['Confirm the crew', false]])
    expect(panel.data.reports).toEqual([{ performanceId: played, startsAt: NIGHT, label: null, submittedAt: NIGHT + 10_800_000, summary: 'A good house.' }])
  })

  it.skipIf(keptOff('companies'))('shows no panel for a production with no tasks and no reports', async () => {
    const id = await engagement(await production())
    const res = await ask('GET', `/api/companies/engagements/${id}/panels`)
    expect(res.body.panels.map((x: { id: string }) => x.id)).not.toContain('productions.work')
  })
})
