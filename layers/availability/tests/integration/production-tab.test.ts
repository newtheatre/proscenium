// AV-24: the Availability tab of a production's workspace. The person's own busy and maybe times from
// today to the production's last performance, and the open requests asking them for this production.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor, type UnitView } from '#kit'
import { call, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tab from '../../server/api/availability/productions/[id].get'
import createVenue from '../../../core/server/api/core/venues/index.post'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import { openRequest } from '../../server/requests'

const app = server({ 'GET /api/availability/productions/:id': tab })
const core = server({ 'POST /api/core/venues': createVenue, 'POST /api/core/productions': createProduction, 'POST /api/core/productions/:id/performances': addPerformance })
const NOV_24 = Date.UTC(2026, 10, 24, 9)
const run = <T>(fn: (unit: UnitView) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
})
async function get<T = any>(actor: Actor, path: string): Promise<{ status: number, body: T }> {
  const response = await call(app, 'GET', path, { actor })
  return { status: response.status, body: await response.json() as T }
}
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', ?)', id, name, NOV_24)
  return id
}
const admin = person(['core.production.create', 'core.performance.schedule', 'core.venue.manage'])
async function production(lastShow: number): Promise<string> {
  const as = async (method: string, path: string, body: unknown) => (await call(core, method, path, { actor: admin, body, headers: { 'idempotency-key': newId('req') } })).json() as Promise<any>
  const venue = await as('POST', '/api/core/venues', { name: `Tab venue ${newId('ven').slice(-6)}` })
  const made = await as('POST', '/api/core/productions', { title: 'Hamlet', kind: 'own' })
  await as('POST', `/api/core/productions/${made.id}/performances`, { venueId: venue.venueId, spaceId: venue.spaceId, startsAt: lastShow })
  return made.id
}
const ask = (accountId: string, more: { sourceRef?: string | null, groupIds?: string[], title: string }) => run(unit => openRequest(unit, {
  sourceRef: more.sourceRef ?? null, groupIds: more.groupIds ?? [], accountIds: [accountId], from: '2026-12-01', to: '2026-12-20', dueOn: '2026-11-30', title: more.title, message: null, openedBy: accountId,
}))

beforeAll(async () => {
  setClock(NOV_24)
  for (const id of ['availability', 'productions']) await setModule(id, true)
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
})

describe('the production workspace tab (AV-24)', () => {
  it.skipIf(keptOff('productions'))('gives the person\'s own busy and maybe times up to the last performance, and the requests for this production', async () => {
    const ana = await account('Ana Actor')
    const hamlet = await production(Date.UTC(2026, 11, 12, 19))
    const lear = await production(Date.UTC(2026, 11, 20, 19))
    const stamp = Date.now()
    await rows('INSERT INTO availability_exceptions (id, account_id, first_date, last_date, from_local, until_local, level, reason, reason_shared, entered_by, created_at, updated_at) VALUES (?, ?, \'2026-12-03\', \'2026-12-03\', \'18:00\', \'21:00\', \'busy\', \'Work\', 0, ?, ?, ?)', newId('avex'), ana, ana, stamp, stamp)
    await rows('INSERT INTO availability_exceptions (id, account_id, first_date, last_date, from_local, until_local, level, reason, reason_shared, entered_by, created_at, updated_at) VALUES (?, ?, \'2026-12-15\', \'2026-12-15\', NULL, NULL, \'busy\', NULL, 0, ?, ?, ?)', newId('avex'), ana, ana, stamp, stamp)
    const byGroup = await ask(ana, { groupIds: [`productions.team:${hamlet}`], title: 'Hamlet: when are you free?' })
    const bySource = await ask(ana, { sourceRef: `core.production:${hamlet}`, title: 'Hamlet: get-in' })
    await ask(ana, { groupIds: [`productions.team:${lear}`], title: 'Lear: when are you free?' })

    const got = await get(person([], { accountId: ana }), `/api/availability/productions/${hamlet}`)
    expect(got.status, JSON.stringify(got.body)).toBe(200)
    expect(got.body).toMatchObject({ from: '2026-11-24', to: '2026-12-12' })
    expect(got.body.days).toEqual([{ date: '2026-12-03', pieces: [{ start: 1080, end: 1260, level: 'busy', reason: 'Work' }] }])
    expect(got.body.requests.map((r: { id: string }) => r.id).sort()).toEqual([byGroup.requestId, bySource.requestId].sort())
    expect(got.body.requests[0]).toMatchObject({ dueOn: '2026-11-30', state: 'asked' })

    const ben = await account('Ben Builder')
    expect((await get(person([], { accountId: ben }), `/api/availability/productions/${hamlet}`)).body).toMatchObject({ days: [], requests: [] })
  })
})
