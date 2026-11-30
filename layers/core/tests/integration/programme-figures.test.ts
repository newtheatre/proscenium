// Core's figures for Reports (REP-24): performances that go ahead, the seats they offer and the
// minutes they take, by the shared keys; a draft performance counts nowhere.
import { beforeAll, describe, expect, it } from 'vitest'
import createVenue from '../../server/api/core/venues/index.post'
import { createPerformance, createProduction, readMeasure } from '../../server/services'
import { changeSetting, createUnit, type UnitView } from '#kit'
import { call, env, inContext, person, server } from '../../../../tests/integration/helpers'

const admin = person(['core.venue.manage', 'core.performance.schedule', 'core.production.view', 'core.production.create'])
const reader = person(['core.production.view'])
const handle = server({ 'POST /api/core/venues': createVenue })
const PERIOD = { from: '2032-03-01', to: '2032-03-31' }
const ids = { production: '', space: '' }

const inUnit = <T>(fn: (unit: UnitView) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
}, admin)
const read = (id: string, query: Record<string, unknown> = {}, actor = reader) => inContext(() => readMeasure(`core.${id}`, { ...PERIOD, by: [], ...query } as never, actor), actor)

beforeAll(async () => {
  await inUnit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  const response = await call(handle, 'POST', '/api/core/venues', { actor: admin, body: { name: 'Figures Hall' } })
  ids.space = (await response.json() as { spaceId: string }).spaceId
  await env.DB.prepare('UPDATE core_spaces SET default_capacity = 100 WHERE id = ?').bind(ids.space).run()
  ids.production = await inUnit(unit => createProduction(unit, { title: 'Figures Show', kind: 'own' }))
  const night = (day: number, hours = 2) => inUnit(unit => createPerformance(unit, { productionId: ids.production, spaceId: ids.space, startsAt: Date.UTC(2032, 2, day, 19, 30), endsAt: Date.UTC(2032, 2, day, 19 + hours, 30) }))
  const [first, second] = [await night(3), await night(4, 3)]
  await night(5)
  await env.DB.prepare("UPDATE core_performances SET state = 'scheduled' WHERE id IN (?, ?)").bind(first, second).run()
  await env.DB.prepare('UPDATE core_performances SET capacity = 80 WHERE id = ?').bind(second).run()
})

describe('core\'s figures (REP-24)', () => {
  it('counts performances that go ahead, their seats and their minutes', async () => {
    expect(await read('performances-count')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 2 }] })
    expect(await read('capacity-scheduled')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 180 }] })
    expect(await read('minutes-performing')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 300 }] })
  })
  it('breaks down by the shared keys and narrows by space and to a production', async () => {
    expect(await read('performances-count', { by: ['day'] })).toEqual({ state: 'ok', rows: [{ keys: { day: '2032-03-03' }, value: 1 }, { keys: { day: '2032-03-04' }, value: 1 }] })
    expect(await read('capacity-scheduled', { by: ['space'], filter: { key: 'space', values: [ids.space] }, scope: { production: ids.production } }))
      .toEqual({ state: 'ok', rows: [{ keys: { space: ids.space }, value: 180 }] })
    expect(await read('performances-count', { from: '2032-04-01', to: '2032-04-30' })).toEqual({ state: 'ok', rows: [{ keys: {}, value: 0 }] })
  })
  it('needs core.production.view', async () => {
    const nobody = person([])
    expect(await read('performances-count', {}, nobody).catch(e => e.code)).toBe('core.access.denied')
  })
})
