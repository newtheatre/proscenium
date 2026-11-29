// REP-18: the Numbers tab on a production, for a person who may read reports there. A grant on one
// production shows it on that production alone, and its figures read there and nowhere else.
import { beforeAll, describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import recordTabs from '../../../core/server/api/core/record-tabs.get'
import oneReport from '../../server/api/reports/definitions/[id]/index.get'
import readFigure from '../../server/api/reports/figures.get'
import { call, person, server, setModule } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready, type House } from '../../../box-office/tests/integration/stage'

const handle = server({ 'GET /api/core/record-tabs': recordTabs, 'GET /api/reports/definitions/:id': oneReport, 'GET /api/reports/figures': readFigure })
const SALES = 'box-office.sales-and-attendance'
let mine: House
let theirs: House
let producer: ReturnType<typeof person>

const get = async (path: string, actor = producer) => {
  const response = await call(handle, 'GET', path, { actor })
  return { status: response.status, body: await response.json() as any }
}
const tabs = async (query: string, actor = producer) => (await get(`/api/core/record-tabs?record=core.production${query}`, actor)).body.tabs.map((t: { id: string }) => t.id)

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await setModule('reports', true)
  mine = await house(40, { startsAt: Date.UTC(2026, 10, 20, 19, 30) })
  theirs = await house(40, { startsAt: Date.UTC(2026, 10, 21, 19, 30) })
  const record = { type: 'core.production', id: mine.productionId }
  producer = person([], { grants: ['reports.report.view', 'box-office.report.view'].map(ability => ({ ability, record, via: 'grant:producer' })) })
})

describe('the Numbers tab (REP-18)', () => {
  it('shows on the producer\'s production and not on another', async () => {
    expect(await tabs(`&id=${mine.productionId}`)).toContain('reports.production')
    expect(await tabs(`&id=${theirs.productionId}`)).not.toContain('reports.production')
  })
  it('shows on every production to someone who may read reports everywhere, and with no production named to nobody', async () => {
    const everywhere = person(['reports.report.view', 'box-office.report.view'])
    expect(await tabs(`&id=${theirs.productionId}`, everywhere)).toContain('reports.production')
    expect(await tabs('', everywhere)).not.toContain('reports.production')
  })
  it('reads the production\'s Sales and attendance there, and refuses another production', async () => {
    const seen = await get(`/api/reports/definitions/${SALES}?scope=production:${mine.productionId}`)
    expect(seen.status, JSON.stringify(seen.body)).toBe(200)
    expect(seen.body.columns.map((f: { id: string, readable: boolean }) => [f.id, f.readable])).toContainEqual(['box-office.gross', true])
    expect((await get(`/api/reports/definitions/${SALES}?scope=production:${theirs.productionId}`)).status).toBe(403)
  })
})
