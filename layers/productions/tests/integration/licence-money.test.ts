// Part 8, licence money: fee lines made on grant and by hand, each announced for Budgets; a withdrawal
// withdraws the unsettled ones; materials on the schedule; the royalty return with typed figures; and
// billing wording on the public page only while the licence is secured.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import schedulePerformance from '../../../core/server/api/core/performances/[id]/schedule.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import { readMeasure } from '#modules/core'
import { call, inContext, keptOff, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import billing from '../../server/contributions/core.public-lines/billing'
import materialsSource from '../../server/contributions/productions.schedule-entry/materials'
import { estimateRoyalties } from '../../server/licence-return'
import { licencesOf } from '../../server/licences'
import licencesGet from '../../server/api/productions/[id]/licences/index.get'
import licencesPost from '../../server/api/productions/[id]/licences/index.post'
import movePost from '../../server/api/productions/[id]/licences/[licence]/move.post'
import feesPost from '../../server/api/productions/[id]/licences/[licence]/fees/index.post'
import feePatch from '../../server/api/productions/[id]/licences/[licence]/fees/[fee].patch'
import materialsPost from '../../server/api/productions/[id]/licences/[licence]/materials/index.post'
import returnGet from '../../server/api/productions/[id]/licences/[licence]/return.get'
import returnPost from '../../server/api/productions/[id]/licences/[licence]/return.post'
import oneReport from '../../../reports/server/api/reports/definitions/[id]/index.get'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/performances/:id/schedule': schedulePerformance,
  'POST /api/core/venues': createVenue,
  'GET /api/productions/:id/licences': licencesGet,
  'POST /api/productions/:id/licences': licencesPost,
  'POST /api/productions/:id/licences/:licence/move': movePost,
  'POST /api/productions/:id/licences/:licence/fees': feesPost,
  'PATCH /api/productions/:id/licences/:licence/fees/:fee': feePatch,
  'POST /api/productions/:id/licences/:licence/materials': materialsPost,
  'GET /api/productions/:id/licences/:licence/return': returnGet,
  'POST /api/productions/:id/licences/:licence/return': returnPost,
  'GET /api/reports/definitions/:id': oneReport,
})
const producer = person(['core.production.create', 'core.performance.schedule', 'core.venue.manage', 'productions.licence.manage'])
const NOW = Date.UTC(2027, 0, 10, 12)

async function req<T = any>(method: string, path: string, body?: object): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(producer), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
let n = 0
const production = async () => (await req('POST', '/api/core/productions', { title: `Money ${++n}`, kind: 'own' })).body.id as string
async function performance(productionId: string, startsAt: number): Promise<string> {
  const venue = await req('POST', '/api/core/venues', { name: `Money venue ${++n}` })
  const made = await req('POST', `/api/core/productions/${productionId}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt, capacity: 100 })
  expect((await req('POST', `/api/core/performances/${made.body.id}/schedule`, {})).status).toBe(200)
  return made.body.id
}
const granted = async (productionId: string, terms: object) => {
  const id = (await req('POST', `/api/productions/${productionId}/licences`, { workTitle: 'The Play', ...terms })).body.id as string
  const moved = await req('POST', `/api/productions/${productionId}/licences/${id}/move`, { to: 'grant', on: '2027-01-05', feeDueOn: '2027-02-01' })
  expect(moved.status, JSON.stringify(moved.body)).toBe(200)
  return id
}
const fees = async (productionId: string) => (await req('GET', `/api/productions/${productionId}/licences`)).body.licences[0].fees as { id: string, kind: string, amountMinor: number, estimated: boolean, dueOn: string, withdrawn: boolean }[]
const announced = (name: string, feeId: string) => rows('SELECT payload FROM core_events WHERE name = ? AND payload LIKE ?', name, `%${feeId}%`)
const run = (write: (unit: UnitView) => Promise<unknown>) => inContext(async () => {
  const unit = createUnit()
  await write(unit.view())
  await unit.commit()
})

beforeAll(async () => {
  setClock(NOW)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({}) })
  await setModule('productions', true)
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
})
afterAll(() => setAccessProvider(testAccess))
beforeEach(() => {
  setClock(NOW)
  resetRateLimits()
})

describe('fees (PD-24)', () => {
  it('makes a flat fee on grant due when the person says, adds one by hand, and announces each', async () => {
    const p = await production()
    const id = await granted(p, { feeBasis: 'flat', flatMinor: 45_000 })
    const [flat] = await fees(p)
    expect(flat).toMatchObject({ kind: 'flat', amountMinor: 45_000, dueOn: '2027-02-01', estimated: false })
    expect(await announced('productions.licence.fee-due', flat!.id)).toHaveLength(1)
    const deposit = await req('POST', `/api/productions/${p}/licences/${id}/fees`, { kind: 'deposit', amountMinor: 5000, dueOn: '2027-01-20' })
    expect(deposit.status).toBe(200)
    expect((await req('PATCH', `/api/productions/${p}/licences/${id}/fees/${deposit.body.id}`, { settledOn: '2027-01-15' })).status).toBe(200)
    expect((await req('POST', `/api/productions/${p}/licences/${id}/move`, { to: 'withdraw' })).status).toBe(200)
    const after = await fees(p)
    expect(after.find(f => f.id === flat!.id)!.withdrawn).toBe(true)
    expect(after.find(f => f.id === deposit.body.id)!.withdrawn).toBe(false)
    expect(await announced('productions.licence.fee-withdrawn', flat!.id)).toHaveLength(1)
  })

  it('withdraws one fee from its row, audited and announced, and refuses changing it after', async () => {
    const p = await production()
    const id = await granted(p, { feeBasis: 'flat', flatMinor: 30_000 })
    const [flat] = await fees(p)
    const path = `/api/productions/${p}/licences/${id}/fees/${flat!.id}`
    expect((await req('PATCH', path, { withdrawn: true })).status).toBe(200)
    expect((await fees(p))[0]!.withdrawn).toBe(true)
    expect(await announced('productions.licence.fee-withdrawn', flat!.id)).toHaveLength(1)
    expect(await rows('SELECT id FROM core_audit WHERE record_type = ? AND record_id = ? AND detail LIKE ?', 'productions.licence', id, `%${flat!.id}%withdrawn%`)).toHaveLength(1)
    expect((await req('PATCH', path, { settledOn: '2027-01-15' })).body.code).toBe('productions.fee.withdrawn')
  })
})

describe('materials (PD-25)', () => {
  it('puts what is still to go back on the schedule', async () => {
    const p = await production()
    const id = await granted(p, {})
    expect((await req('POST', `/api/productions/${p}/licences/${id}/materials`, { description: 'Rehearsal scripts', quantity: 20, dueBackOn: '2027-03-01' })).status).toBe(200)
    expect((await req('POST', `/api/productions/${p}/licences/${id}/materials`, { description: 'Full score', dueBackOn: '2027-03-01', returnedOn: '2027-02-20' })).status).toBe(200)
    const entries = await inContext(() => materialsSource.read(p, '2027-02-01', '2027-03-31'))
    expect(entries.map(e => e.title)).toEqual(['Rehearsal scripts'])
  })
})

describe('the royalty return (PD-26)', () => {
  it('waits for the last performance, takes typed figures where none are read, and fixes the line', async () => {
    const p = await production()
    const first = await performance(p, Date.UTC(2027, 1, 10, 19))
    const second = await performance(p, Date.UTC(2027, 1, 11, 19))
    const id = await granted(p, { feeBasis: 'royalty-with-minimum', royaltyBp: 1000, minimumMinor: 5000, royaltyMeasure: 'box-office.gross' })
    const [line] = await fees(p)
    expect(line).toMatchObject({ kind: 'royalty', estimated: true, dueOn: '2027-02-25', amountMinor: 10_000 })
    expect((await req('GET', `/api/productions/${p}/licences/${id}/return`)).body.panel).toBeNull()

    setClock(Date.UTC(2027, 1, 12, 12))
    const panel = (await req('GET', `/api/productions/${p}/licences/${id}/return`)).body.panel
    expect(panel).toMatchObject({ complete: false, sent: false })
    expect((await req('POST', `/api/productions/${p}/licences/${id}/return`, { figures: { [first]: 80_000 } })).body.code).toBe('productions.return.figures-missing')
    const sent = await req('POST', `/api/productions/${p}/licences/${id}/return`, { figures: { [first]: 80_000, [second]: 20_000 } })
    expect(sent.body.totalMinor).toBe(8000 + 5000)
    expect((await fees(p))[0]).toMatchObject({ amountMinor: 13_000, estimated: false })
    expect((await req('GET', `/api/productions/${p}/licences/${id}/return`)).body.panel).toMatchObject({ sent: true, totalMinor: 13_000 })
    expect((await req('POST', `/api/productions/${p}/licences/${id}/return`, { figures: {} })).status).toBe(409)
  })

  it.skipIf(keptOff('box-office') || keptOff('reports'))('gives each performance\'s figure and royalty to Reports, from the sent return or the live terms', async () => {
    const reader = person(['productions.licence.view'])
    const read = (id: string, p: string) => inContext(() => readMeasure(`productions.${id}`, { from: '2027-02-01', to: '2027-03-31', by: ['performance'], scope: { production: p } }, reader), reader)
    const byPerformance = (answer: { state: string, rows?: { keys: { performance?: string }, value: number }[] }) =>
      Object.fromEntries((answer.rows ?? []).map(r => [r.keys.performance, r.value]))
    const flat = await production()
    const one = await performance(flat, Date.UTC(2027, 1, 20, 19))
    const two = await performance(flat, Date.UTC(2027, 1, 21, 19))
    await granted(flat, { feeBasis: 'per-performance', flatMinor: 7500 })
    expect(byPerformance(await read('royalty-due', flat))).toEqual({ [one]: 7500, [two]: 7500 })
    expect(byPerformance(await read('licensed-figure', flat))).toEqual({})

    const p = await production()
    const first = await performance(p, Date.UTC(2027, 2, 10, 19))
    const second = await performance(p, Date.UTC(2027, 2, 11, 19))
    const id = await granted(p, { feeBasis: 'royalty-with-minimum', royaltyBp: 1000, minimumMinor: 5000, royaltyMeasure: 'box-office.gross' })
    setClock(Date.UTC(2027, 2, 12, 12))
    expect((await req('POST', `/api/productions/${p}/licences/${id}/return`, { figures: { [first]: 80_000, [second]: 20_000 } })).status).toBe(200)
    expect(byPerformance(await read('licensed-figure', p))).toEqual({ [first]: 80_000, [second]: 20_000 })
    expect(byPerformance(await read('royalty-due', p))).toEqual({ [first]: 8000, [second]: 5000 })
    expect(await read('royalty-due', p)).toMatchObject({ rows: [{ currency: 'GBP' }, { currency: 'GBP' }] })

    await setModule('reports', true)
    await setModule('box-office', true)
    const report = await call(handle, 'GET', `/api/reports/definitions/productions.licensing-return?scope=production:${p}`, { actor: person(['reports.report.view', 'productions.licence.view', 'box-office.report.view']) })
    const body = await report.json() as { breakdown: string, columns: { id: string, readable: boolean }[] }
    expect(report.status, JSON.stringify(body)).toBe(200)
    expect(body.columns.map(c => [c.id, c.readable])).toEqual([['box-office.tickets-sold', true], ['productions.licensed-figure', true], ['productions.royalty-due', true]])
  })

  it('moves an estimated line with the return date and announces only a change', async () => {
    const p = await production()
    await performance(p, Date.UTC(2027, 1, 10, 19))
    await granted(p, { feeBasis: 'per-performance', flatMinor: 7500 })
    const [line] = await fees(p)
    expect(line).toMatchObject({ amountMinor: 7500, estimated: true })
    await performance(p, Date.UTC(2027, 1, 20, 19))
    await run(unit => estimateRoyalties(unit, licencesOf))
    expect((await fees(p))[0]).toMatchObject({ amountMinor: 15_000 })
    await run(unit => estimateRoyalties(unit, licencesOf))
    expect(await announced('productions.licence.fee-due', line!.id)).toHaveLength(2)
  })
})

describe('billing wording (PD-27)', () => {
  it('shows a secured licence\'s wording under the credits and drops it when the licence lapses', async () => {
    const p = await production()
    const id = await granted(p, { billingWording: 'By arrangement with Samuel French' })
    await req('POST', `/api/productions/${p}/licences`, { workTitle: 'A song', billingWording: 'Not yet' })
    expect(await inContext(() => billing.read(p))).toEqual([{ text: 'By arrangement with Samuel French', placement: 'credits', order: 1 }])
    expect((await req('POST', `/api/productions/${p}/licences/${id}/move`, { to: 'withdraw' })).status).toBe(200)
    expect(await inContext(() => billing.read(p))).toEqual([])
  })
})
