// A performance and a season each have a record page (UI-12), so other modules' tabs have a place:
// their routes answer for that record only, and the palette and record fields open those pages.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import createVenue from '../../server/api/core/venues/index.post'
import createSeason from '../../server/api/core/seasons/index.post'
import getPerformanceRoute from '../../server/api/core/performances/[id]/index.get'
import getSeasonRoute from '../../server/api/core/seasons/[id]/index.get'
import records from '../../server/api/core/records.get'
import performanceResolver from '../../server/contributions/core.record-resolver/performance'
import { decideAccess } from '../../server/interface/access'
import { createPerformance, createProduction } from '../../server/services'
import { changeSetting, createUnit, type UnitView } from '#kit'
import { call, env, inContext, person, server } from '../../../../tests/integration/helpers'

const admin = person(['core.venue.manage', 'core.season.manage', 'core.performance.schedule', 'core.production.view', 'core.production.create'])
const handle = server({
  'POST /api/core/venues': createVenue,
  'POST /api/core/seasons': createSeason,
  'GET /api/core/performances/:id': getPerformanceRoute,
  'GET /api/core/seasons/:id': getSeasonRoute,
  'GET /api/core/records': records,
})
const req = async (method: string, path: string, body?: object, actor = admin) => {
  const r = await call(handle, method, path, { actor, body })
  return { status: r.status, body: await r.json() as any }
}
const inUnit = <T>(fn: (unit: UnitView) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit)
  await unit.commit()
  return out
}, admin)

beforeEach(async () => {
  await inUnit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
})
afterEach(async () => {
  await env.DB.prepare("DELETE FROM core_settings WHERE key = 'core.locale.time-zone'").run()
})

describe('record pages for a performance and a season', () => {
  it('answers one season with its productions counted, and resolves it to its own page', async () => {
    const { id: seasonId } = (await req('POST', '/api/core/seasons', { name: 'Spring Pages', startsOn: '2032-01-01', endsOn: '2032-04-30' })).body
    await inUnit(unit => createProduction(unit, { title: 'Paged Play', kind: 'own', seasonId }))

    const got = await req('GET', `/api/core/seasons/${seasonId}`)
    expect(got.status).toBe(200)
    expect(got.body.season).toMatchObject({ id: seasonId, name: 'Spring Pages', startsOn: '2032-01-01', endsOn: '2032-04-30', state: 'draft', productions: 1 })
    expect((await req('GET', '/api/core/seasons/sea_missing')).status).toBe(404)
    expect((await req('GET', `/api/core/seasons/${seasonId}`, undefined, person([]))).status).toBe(403)

    const shown = await req('GET', `/api/core/records?type=core.season&ids=${seasonId}`)
    expect(shown.body.records).toEqual([{ type: 'core.season', id: seasonId, title: 'Spring Pages', to: `/console/programme/seasons/${seasonId}` }])
  })

  it('answers one performance with whether its production shows credits, and resolves it to its own page', async () => {
    const venue = (await req('POST', '/api/core/venues', { name: 'Paged Hall' })).body
    const productionId = await inUnit(unit => createProduction(unit, { title: 'Paged Show', kind: 'own' }))
    const performanceId = await inUnit(unit => createPerformance(unit, { productionId, spaceId: venue.spaceId, startsAt: Date.parse('2032-02-03T19:30:00Z'), endsAt: Date.parse('2032-02-03T21:30:00Z') }))

    const got = await req('GET', `/api/core/performances/${performanceId}`)
    expect(got.body).toMatchObject({ id: performanceId, productionId, productionTitle: 'Paged Show', creditsPublic: true, venueName: 'Paged Hall', state: 'draft' })

    expect(await inContext(() => performanceResolver.resolve(performanceId))).toEqual({ title: 'Paged Show', to: `/console/programme/performances/${performanceId}`, parent: { type: 'core.production', id: productionId } })
  })

  it('opens both pages to anyone who may see productions, not only to programme planners', async () => {
    const reader = person(['core.production.view'])
    for (const path of ['/console/programme/performances/perf_any', '/console/programme/seasons/sea_any']) {
      expect(await inContext(() => decideAccess(reader, path), reader)).toEqual({ decision: 'allow' })
    }
  })
})
