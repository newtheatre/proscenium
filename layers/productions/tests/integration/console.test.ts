// Productions on the console (PD-34): the readiness lines, the home cards' counts, and the list's
// columns, each only where the person may see it.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock, today, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import schedulePerformance from '../../../core/server/api/core/performances/[id]/schedule.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import { readMeasure } from '#modules/core'
import { inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import columnsGet from '../../server/api/productions/columns.get'
import { overdueTasks, reportsOutstanding } from '../../server/console-counts'
import { reportsSubmittedCheck, stageManagerCheck, termsFitCheck } from '../../server/readiness'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/performances/:id/schedule': schedulePerformance,
  'POST /api/core/venues': createVenue,
  'POST /api/productions/:id/team': teamPost,
  'GET /api/productions/columns': columnsGet,
})
const NIGHT = Date.UTC(2026, 11, 7, 19, 30) // not-policy: a test's fixed evening
const HOUR = 3_600_000
const staff = person(['core.production.create', 'core.production.edit', 'core.performance.schedule', 'core.venue.manage', 'productions.team.manage', 'productions.task.view', 'productions.licence.view', 'productions.report.view'])
const nobody = person([])

async function req<T = any>(method: string, path: string, body?: object, actor = staff): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
const run = (write: (unit: UnitView) => Promise<unknown>) => inContext(async () => {
  const unit = createUnit()
  await write(unit.view())
  await unit.commit()
})
let n = 0
async function production(): Promise<string> {
  return (await req('POST', '/api/core/productions', { title: `Console ${++n}`, kind: 'own' })).body.id
}
async function performance(productionId: string, startsAt: number): Promise<string> {
  const venue = await req('POST', '/api/core/venues', { name: `Console venue ${++n}` })
  const made = await req('POST', `/api/core/productions/${productionId}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt, endsAt: startsAt + 2 * HOUR, capacity: 100 })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  expect((await req('POST', `/api/core/performances/${made.body.id}/schedule`, {})).status).toBe(200)
  return made.body.id
}
async function task(productionId: string, kind: 'task' | 'milestone', title: string, dueOn: string): Promise<void> {
  await rows('INSERT INTO productions_tasks (id, production_id, kind, title, due_on, state, sort, created_at) VALUES (?, ?, ?, ?, ?, \'open\', 0, ?)', newId('ptsk'), productionId, kind, title, dueOn, nowMs())
}
async function licence(productionId: string, state: string, performancesLicensed: number | null = null): Promise<void> {
  await rows('INSERT INTO productions_licences (id, production_id, work_title, kind, state, applied_on, decided_on, performances_licensed, currency, created_at, updated_at) VALUES (?, ?, \'Work\', \'performance\', ?, \'2026-10-01\', ?, ?, \'GBP\', 0, 0)', newId('plic'), productionId, state, state === 'granted' ? '2026-10-08' : null, performancesLicensed)
}
const line = (check: typeof termsFitCheck, id: string) => inContext(() => check.check(id))

beforeAll(async () => {
  setClock(NIGHT - 10 * 24 * HOUR)
  await setModule('productions', true)
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await run(unit => seed({ payload: { moduleId: 'productions' } } as never, unit))
})
afterAll(() => setClock(null))
beforeEach(() => resetRateLimits())

describe('the readiness lines (PD-34)', () => {
  it('reports the terms against the performances, a stage manager on the team, and the reports after the run', async () => {
    const p = await production()
    const first = await performance(p, NIGHT)
    await performance(p, NIGHT + 24 * HOUR)
    expect(await line(termsFitCheck, p)).toBeNull()
    await licence(p, 'granted', 1)
    expect(await line(termsFitCheck, p)).toMatchObject({ done: false, needed: false })
    await rows('UPDATE productions_licences SET performances_licensed = 2 WHERE production_id = ?', p)
    expect(await line(termsFitCheck, p)).toMatchObject({ done: true })

    expect(await line(stageManagerCheck, p)).toMatchObject({ done: false })
    const sm = (await rows<{ id: string }>('SELECT id FROM productions_positions WHERE name = \'Stage manager\''))[0]!.id
    const ida = newId('acc')
    await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, \'Ida Stage\', \'staff\', 0)', ida)
    expect((await req('POST', `/api/productions/${p}/team`, { accountId: ida, positionId: sm })).status).toBe(200)
    expect(await line(stageManagerCheck, p)).toMatchObject({ done: true })

    expect(await line(reportsSubmittedCheck, p)).toBeNull()
    setClock(NIGHT + 3 * 24 * HOUR)
    expect(await line(reportsSubmittedCheck, p)).toMatchObject({ done: false, sentence: '2 show reports not submitted' })
    await rows('INSERT INTO productions_show_reports (id, performance_id, production_id, state, submitted_at, snapshot, created_at, updated_at) VALUES (?, ?, ?, \'submitted\', 1, \'{}\', 1, 1)', newId('pshr'), first, p)
    expect(await line(reportsSubmittedCheck, p)).toMatchObject({ sentence: '1 show report not submitted' })
    expect(await inContext(() => reportsOutstanding(staff))).toBeGreaterThanOrEqual(1)
    expect(await inContext(() => reportsOutstanding(nobody))).toBe(0)
    setClock(NIGHT - 10 * 24 * HOUR)
  })
})

describe('the home cards and the list columns (PD-34)', () => {
  it('counts overdue tasks and names the next milestone and the rights, for those who may see them', async () => {
    const p = await production()
    const on = await inContext(() => today())
    const before = await inContext(() => overdueTasks(staff))
    await task(p, 'task', 'Book the get-in', '2026-01-01')
    await task(p, 'milestone', 'Tech', '2027-01-04')
    await task(p, 'milestone', 'Dress', '2027-01-05')
    await licence(p, 'applied')
    expect(await inContext(() => overdueTasks(staff))).toBe(before + 1)
    expect(await inContext(() => overdueTasks(nobody))).toBe(0)
    const cells = (await req('GET', '/api/productions/columns')).body.rows[p]
    expect(cells).toEqual({ rights: 'open', overdue: 1, nextMilestone: { title: 'Tech', dueOn: '2027-01-04' } })
    expect(on < '2027-01-04').toBe(true)
    expect((await req('GET', '/api/productions/columns', undefined, nobody)).body.rows[p]).toEqual({})
  })
})

describe('the figures (PD-34)', () => {
  it('counts reports submitted and late, tasks overdue, licences by state and royalties by currency', async () => {
    const p = await production()
    const played = await performance(p, NIGHT)
    await performance(p, NIGHT + 24 * HOUR)
    await task(p, 'task', 'Overdue', '2026-01-01')
    await licence(p, 'granted', 2)
    const lic = (await rows<{ id: string }>('SELECT id FROM productions_licences WHERE production_id = ?', p))[0]!.id
    await rows('INSERT INTO productions_licence_fees (id, licence_id, kind, amount_minor, estimated, due_on, created_at, updated_at) VALUES (?, ?, \'royalty\', 12500, 1, \'2026-12-20\', 0, 0)', newId('plfe'), lic)
    await rows('INSERT INTO productions_show_reports (id, performance_id, production_id, state, submitted_at, snapshot, created_at, updated_at) VALUES (?, ?, ?, \'submitted\', 1, \'{}\', 1, 1)', newId('pshr'), played, p)
    setClock(NIGHT + 3 * 24 * HOUR)
    const reader = person(['productions.report.view', 'productions.task.view', 'productions.licence.view'])
    const read = (id: string, by: string[] = []) => inContext(() => readMeasure(`productions.${id}`, { from: '2026-12-01', to: '2026-12-31', by: by as never, scope: { production: p } }, reader), reader)
    expect(await read('show-reports-submitted')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 1 }] })
    const strand = newId('col')
    await rows('INSERT INTO core_collections (id, slug, name, colour, created_at) VALUES (?, ?, \'Reports strand\', \'#336699\', 0)', strand, strand)
    await rows('INSERT INTO core_collection_productions (collection_id, production_id) VALUES (?, ?)', strand, p)
    expect(await read('show-reports-submitted', ['collection'])).toEqual({ state: 'ok', rows: [{ keys: { collection: strand }, value: 1 }] })
    expect(await read('show-reports-late')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 1 }] })
    expect(await read('tasks-overdue')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 1 }] })
    expect(await read('licences', ['productions.licence-state'])).toEqual({ state: 'ok', rows: [{ keys: { 'productions.licence-state': 'granted' }, value: 1 }] })
    expect(await read('royalty-due')).toMatchObject({ state: 'ok', rows: [{ keys: {}, value: 12500, currency: 'GBP' }] })
    setClock(NIGHT - 10 * 24 * HOUR)
  })
})
