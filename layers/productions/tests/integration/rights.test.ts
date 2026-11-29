// Part 8, rights: rights holders, the licence life cycle with its required fields, the term checks that
// only warn, the royalty return's due date, and licence:secured closing and reopening its tasks.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import schedulePerformance from '../../../core/server/api/core/performances/[id]/schedule.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import { inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import followLicences from '../../server/listeners/follow-licences'
import holdersGet from '../../server/api/productions/rights-holders/index.get'
import holdersPost from '../../server/api/productions/rights-holders/index.post'
import holderPatch from '../../server/api/productions/rights-holders/[id].patch'
import allGet from '../../server/api/productions/licences/index.get'
import licencesGet from '../../server/api/productions/[id]/licences/index.get'
import licencesPost from '../../server/api/productions/[id]/licences/index.post'
import licencePatch from '../../server/api/productions/[id]/licences/[licence]/index.patch'
import movePost from '../../server/api/productions/[id]/licences/[licence]/move.post'
import tasksPost from '../../server/api/productions/[id]/tasks/index.post'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/performances/:id/schedule': schedulePerformance,
  'POST /api/core/venues': createVenue,
  'GET /api/productions/rights-holders': holdersGet,
  'POST /api/productions/rights-holders': holdersPost,
  'PATCH /api/productions/rights-holders/:id': holderPatch,
  'GET /api/productions/licences': allGet,
  'GET /api/productions/:id/licences': licencesGet,
  'POST /api/productions/:id/licences': licencesPost,
  'PATCH /api/productions/:id/licences/:licence': licencePatch,
  'POST /api/productions/:id/licences/:licence/move': movePost,
  'POST /api/productions/:id/tasks': tasksPost,
})
const producer = person(['core.production.create', 'core.performance.schedule', 'core.venue.manage', 'productions.licence.manage', 'productions.task.manage'])

async function req<T = any>(method: string, path: string, body?: object, actor = producer): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
let n = 0
async function production(kind = 'own'): Promise<string> {
  return (await req('POST', '/api/core/productions', { title: `Rights ${++n}`, kind })).body.id
}
async function performance(productionId: string, startsAt: number, capacity = 100): Promise<void> {
  const venue = await req('POST', '/api/core/venues', { name: `Rights venue ${++n}` })
  const made = await req('POST', `/api/core/productions/${productionId}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt, capacity })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  expect((await req('POST', `/api/core/performances/${made.body.id}/schedule`, {})).status).toBe(200)
}
const licence = async (productionId: string, body: object = {}) => req('POST', `/api/productions/${productionId}/licences`, { workTitle: 'The Play', ...body })
const move = (productionId: string, id: string, body: object) => req('POST', `/api/productions/${productionId}/licences/${id}/move`, body)
const page = async (productionId: string) => (await req('GET', `/api/productions/${productionId}/licences`)).body
const settle = (productionId: string) => inContext(async () => {
  const unit = createUnit()
  await followLicences({ name: 'productions.licence.state-changed', payload: { productionId } } as never, unit.view())
  await unit.commit()
})

beforeAll(async () => {
  setAccessProvider({ ...testAccess, factAbilities: async () => ({}) })
  await setModule('productions', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
})
afterAll(() => setAccessProvider(testAccess))
beforeEach(() => resetRateLimits())

describe('rights holders (PD-20)', () => {
  it('adds, refuses a second with the same name, and archives', async () => {
    const made = await req('POST', '/api/productions/rights-holders', { name: 'Concord Theatricals', licensingEmail: 'Licensing@Concord.example', website: 'https://concord.example' })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect((await req('POST', '/api/productions/rights-holders', { name: 'Concord Theatricals' })).body.code).toBe('productions.rights-holder.name-taken')
    expect((await req('POST', '/api/productions/rights-holders', { name: 'Bad', website: 'http://plain.example' })).status).toBe(422)
    expect((await req('PATCH', `/api/productions/rights-holders/${made.body.id}`, { archived: true })).status).toBe(200)
    const { holders } = (await req('GET', '/api/productions/rights-holders')).body
    expect(holders.find((h: { id: string }) => h.id === made.body.id)).toMatchObject({ archived: true, licensingEmail: 'licensing@concord.example' })
    expect((await req('GET', '/api/productions/rights-holders', undefined, person([]))).status).toBe(403)
  })
})

describe('the licence life cycle (PD-21)', () => {
  it('starts to apply, not needed with a reason, or held by the company only on a visiting or hire production', async () => {
    const own = await production()
    expect((await licence(own, { state: 'held-by-company' })).body.code).toBe('productions.licence.held-by-company')
    expect((await licence(own, { state: 'not-needed' })).status).toBe(422)
    expect((await licence(own, { state: 'not-needed', notNeededReason: 'public-domain' })).status).toBe(200)
    expect((await licence(await production('visiting'), { state: 'held-by-company' })).status).toBe(200)
    expect((await page(own)).licences[0]).toMatchObject({ state: 'not-needed', notNeededReason: 'public-domain', currency: expect.any(String) })
  })

  it('needs the dates, the fee columns the basis asks for, and records one of two presses', async () => {
    const p = await production()
    const id = (await licence(p, { feeBasis: 'royalty' })).body.id
    expect((await move(p, id, { to: 'apply' })).status).toBe(422)
    expect((await move(p, id, { to: 'apply', on: '2026-11-01' })).status).toBe(200)
    expect((await move(p, id, { to: 'grant', on: '2026-11-10' })).body.code).toBe('productions.licence.fees')
    expect((await req('PATCH', `/api/productions/${p}/licences/${id}`, { royaltyBp: 1000, royaltyMeasure: 'box-office.net-of-vat' })).status).toBe(200)
    const [first, second] = await Promise.all([move(p, id, { to: 'grant', on: '2026-11-10' }), move(p, id, { to: 'grant', on: '2026-11-10' })])
    expect([first.status, second.status].sort()).toEqual([200, 409])
    expect((await page(p)).licences[0]).toMatchObject({ state: 'granted', appliedOn: '2026-11-01', decidedOn: '2026-11-10' })
    expect((await move(p, id, { to: 'refuse', on: '2026-11-11' })).status).toBe(409)
  })

  it('applies again after a refusal, and withdraws from any state but not needed', async () => {
    const p = await production()
    const id = (await licence(p)).body.id
    await move(p, id, { to: 'apply', on: '2026-11-01' })
    expect((await move(p, id, { to: 'refuse', on: '2026-11-05' })).status).toBe(200)
    expect((await move(p, id, { to: 'apply', on: '2026-11-06' })).status).toBe(200)
    expect((await move(p, id, { to: 'withdraw' })).body.state).toBe('withdrawn')
    const none = (await licence(p, { state: 'not-needed', notNeededReason: 'devised' })).body.id
    expect((await move(p, none, { to: 'withdraw' })).status).toBe(409)
  })
})

describe('terms and the return (PD-22)', () => {
  it('warns when the performances outgrow the licence, and dates the return from the last performance', async () => {
    const p = await production()
    await performance(p, Date.UTC(2027, 1, 10, 19))
    await performance(p, Date.UTC(2027, 1, 12, 19), 250)
    const id = (await licence(p, { performancesLicensed: 1, licensedFrom: '2027-02-01', licensedTo: '2027-02-11', capacityLimit: 200, feeBasis: 'royalty', royaltyBp: 1000, royaltyMeasure: 'box-office.gross' })).body.id
    expect((await move(p, id, { to: 'grant', on: '2026-12-01' })).status).toBe(200)
    const l = (await page(p)).licences[0]
    expect(l.warnings).toEqual([
      { code: 'too-many-performances', scheduled: 2, licensed: 1 },
      { code: 'outside-dates', count: 1 },
      { code: 'over-capacity', count: 1, limit: 200 },
    ])
    expect(l.returnDueOn).toBe('2027-02-26')
    expect((await req('PATCH', `/api/productions/${p}/licences/${id}`, { returnDueOn: '2027-03-31' })).status).toBe(200)
    expect((await page(p)).licences[0].returnDueOn).toBe('2027-03-31')
    const listed = (await req('GET', '/api/productions/licences?returnDue=1')).body.licences
    expect(listed.some((x: { id: string }) => x.id === id)).toBe(true)
  })
})

describe('licence:secured (PD-16)', () => {
  it('closes once every standing licence is secured and reopens when one is not', async () => {
    const p = await production()
    const task = (await req('POST', `/api/productions/${p}/tasks`, { title: 'Rights secured', kind: 'milestone', closesWhen: 'licence:secured' })).body.id
    const state = async () => (await rows<{ state: string }>('SELECT state FROM productions_tasks WHERE id = ?', task))[0]!.state
    const play = (await licence(p)).body.id
    await settle(p)
    expect(await state()).toBe('open')
    expect((await move(p, play, { to: 'grant', on: '2026-11-20' })).status).toBe(200)
    await settle(p)
    expect(await state()).toBe('done')
    expect((await page(p)).secured).toBe(true)
    await licence(p, { workTitle: 'A song', kind: 'music' })
    await settle(p)
    expect(await state()).toBe('open')
  })
})
