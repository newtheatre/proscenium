// REP-18: the Numbers tab on a production, for a person who may read reports there. A grant on one
// production shows it on that production alone, and its figures read there and nowhere else.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import recordTabs from '../../../core/server/api/core/record-tabs.get'
import oneReport from '../../server/api/reports/definitions/[id]/index.get'
import readFigure from '../../server/api/reports/figures.get'
import { createSeason } from '../../../core/server/programme/service'
import listReports from '../../server/api/reports/definitions/index.get'
import { call, env, inContext, person, server, setModule } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready, type House } from '../../../box-office/tests/integration/stage'

const handle = server({ 'GET /api/reports/definitions': listReports, 'GET /api/core/record-tabs': recordTabs, 'GET /api/reports/definitions/:id': oneReport, 'GET /api/reports/figures': readFigure })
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
  it('is drawn as a section of the production\'s Money tab (UI-46)', async () => {
    const { body } = await get(`/api/core/record-tabs?record=core.production&id=${mine.productionId}`)
    expect(body.tabs.find((t: { id: string }) => t.id === 'reports.production')).toMatchObject({ within: 'money' })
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

describe('a season\'s Numbers and the committee\'s reports (REP-18, REP-25)', () => {
  const reader = person(['reports.report.view', 'box-office.report.view', 'core.production.view'])
  let seasonId = ''
  beforeAll(async () => {
    seasonId = await inContext(async () => {
      const unit = createUnit()
      const id = await createSeason(unit.view(), { name: 'Numbers season', startsOn: '2026-09-01', endsOn: '2027-07-31' })
      await unit.commit()
      return id
    }, reader)
    await env.DB.prepare('UPDATE core_productions SET season_id = ? WHERE id = ?').bind(seasonId, mine.productionId).run()
  })

  it('shows Numbers on a season to someone who may read reports', async () => {
    expect((await get(`/api/core/record-tabs?record=core.season&id=${seasonId}`, reader)).body.tabs.map((t: { id: string }) => t.id)).toContain('reports.season')
    expect((await get(`/api/core/record-tabs?record=core.season&id=${seasonId}`, person(['box-office.report.view']))).body.tabs.map((t: { id: string }) => t.id)).not.toContain('reports.season')
  })
  it('reads Season at a glance by production, with Box office\'s figures joining and the Bar\'s left out while it is off', async () => {
    const seen = await get(`/api/reports/definitions/reports.season?scope=season:${seasonId}`, reader)
    expect(seen.status, JSON.stringify(seen.body)).toBe(200)
    expect(seen.body.period).toEqual({ rule: 'scope', from: '2026-09-01', to: '2027-07-31' })
    const ids = seen.body.columns.map((c: { id: string }) => c.id)
    expect(ids).toEqual(expect.arrayContaining(['core.performances-count', 'core.capacity-scheduled', 'box-office.tickets-sold', 'box-office.net']))
    expect(ids).not.toContain('bar.takings')
    expect(seen.body.breakdowns).toContain('production')
  })
  it('joins Budgets\' spent while Budgets is on, for those who may see budgets', async () => {
    await setModule('budgets', true)
    try {
      const budgets = ['budgets.spent']
      const columns = async (actor: ReturnType<typeof person>) => (await get(`/api/reports/definitions/reports.season?scope=season:${seasonId}`, actor)).body.columns
      const seen = await columns(person(['reports.report.view', 'core.production.view', 'budgets.budget.view']))
      expect(seen.filter((c: { id: string }) => budgets.includes(c.id)).map((c: { id: string, extra?: boolean }) => [c.id, !!c.extra])).toEqual(budgets.map(id => [id, true]))
      expect((await columns(reader)).map((c: { id: string }) => c.id)).not.toContain('budgets.spent')
    }
    finally {
      await setModule('budgets', false)
    }
  })
  it('lists both committee reports under the year', async () => {
    const listed = (await get('/api/reports/definitions', reader)).body.reports.filter((r: { area: string }) => r.area === 'year').map((r: { id: string }) => r.id)
    expect(listed).toEqual(['reports.season', 'reports.year'])
  })
})
