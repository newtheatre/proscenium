// REP-26 and rule D5: a manager pins a report about the whole theatre to a committee post; the post's
// handover pack runs it for the year it hands over, as totals and a link. Archiving names the posts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor } from '#kit'
import { setAccessProvider } from '#kit/access'
import { resetRateLimits } from '#kit/ratelimit'
import saveReport from '../../server/api/reports/definitions/index.post'
import oneReport from '../../server/api/reports/definitions/[id]/index.get'
import archiveReport from '../../server/api/reports/definitions/[id]/archive.post'
import pinsGet from '../../server/api/reports/pins/index.get'
import pinsPost from '../../server/api/reports/pins/index.post'
import pinDelete from '../../server/api/reports/pins/[id].delete'
import pinned from '../../server/contributions/governance.handover-section/pinned'
import { call, env, inContext, keptOff, person, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready } from '../../../box-office/tests/integration/stage'

const handle = server({
  'POST /api/reports/definitions': saveReport,
  'GET /api/reports/definitions/:id': oneReport,
  'POST /api/reports/definitions/:id/archive': archiveReport,
  'GET /api/reports/pins': pinsGet,
  'POST /api/reports/pins': pinsPost,
  'DELETE /api/reports/pins/:id': pinDelete,
})
const manager = person(['reports.report.manage', 'box-office.report.view'])
const known = new Map<string, Actor>([[manager.accountId!, manager]])
const YEAR = { from: '2026-08-01', to: '2027-07-31' }
let postId = ''

const send = async (method: string, path: string, body?: unknown, actor: Actor = manager) => {
  const response = await call(handle, method, path, { actor, body })
  return { status: response.status, body: await response.json() as any }
}
const save = async (name: string, scopeKind: string, periodRule: string) => {
  const made = await send('POST', '/api/reports/definitions', { name, columns: [{ measure: 'box-office.capacity' }], rowsBy: 'performance', acrossBy: null, scopeKind, periodRule })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  return made.body.id as string
}
const render = () => inContext(() => pinned.render({ postId, committeeYear: YEAR }))

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  setAccessProvider({ ...testAccess, grants: async actor => known.get(actor.accountId ?? '')?.grants ?? actor.grants ?? [] })
  await ready()
  await setModule('reports', true)
  await setModule('governance', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.organisation.year-end', '07-31', { reason: 'test', confirm: true })
    await unit.commit()
  })
  const body = newId('gvb')
  postId = newId('gvp')
  await env.DB.prepare('INSERT INTO governance_bodies (id, name, sort_order, created_at, updated_at) VALUES (?, \'Committee\', 0, 0, 0)').bind(body).run()
  await env.DB.prepare('INSERT INTO governance_posts (id, body_id, key, name, term_rule, sort_order, created_at, updated_at) VALUES (?, ?, \'treasurer\', \'Treasurer\', \'year_end\', 0, 0, 0)').bind(postId, body).run()
  await house(40, { startsAt: Date.UTC(2026, 10, 20, 19, 30) })
})
afterAll(() => setAccessProvider(testAccess))

describe('pinning a report to a post (REP-26, D5)', () => {
  it.skipIf(keptOff('governance'))('pins a report about the whole theatre once, and refuses one about a production', async () => {
    const id = await save('Seats this year', 'none', 'committee-year')
    expect((await send('GET', `/api/reports/definitions/${id}`)).body.mayPin).toBe(true)
    expect((await send('GET', `/api/reports/pins?report=${id}`)).body).toEqual({ pins: [], posts: [{ id: postId, title: 'Treasurer (Committee)' }] })
    const made = await send('POST', '/api/reports/pins', { report: id, postId })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect((await send('POST', '/api/reports/pins', { report: id, postId })).body.code).toBe('reports.pin.already')
    expect((await send('GET', `/api/reports/pins?report=${id}`)).body.pins).toEqual([{ id: made.body.id, postId, post: 'Treasurer (Committee)' }])

    const scoped = await save('Seats for a show', 'production', 'scope')
    expect((await send('POST', '/api/reports/pins', { report: scoped, postId })).body.code).toBe('reports.pin.needs-whole-theatre')
    expect((await send('POST', '/api/reports/pins', { report: id, postId: 'gvp_nothing' })).body.code).toBe('reports.pin.unknown-post')
    expect((await send('POST', '/api/reports/pins', { report: id, postId }, person(['reports.report.create']))).status).toBe(403)
  })

  it.skipIf(keptOff('governance'))('gives the handover pack each pinned report\'s totals for the year and a link, until it is archived', async () => {
    const id = await save('Capacity in the year', 'none', 'committee-year')
    const { body: pin } = await send('POST', '/api/reports/pins', { report: id, postId })
    const section = await render()
    expect(section?.blocks).toContainEqual({ kind: 'figures', rows: [{ label: 'Capacity in the year: Capacity', value: '40' }] })
    expect(section?.blocks.find(b => b.kind === 'links')?.rows).toContainEqual({ label: 'Capacity in the year', href: `/console/reports/${id}?period=chosen&from=2026-08-01&to=2027-07-31` })

    const archived = await send('POST', `/api/reports/definitions/${id}/archive`, { archived: true })
    expect(archived.body.pinned).toEqual(['Treasurer (Committee)'])
    expect((await render())?.blocks.find(b => b.kind === 'links')?.rows.map(r => r.label)).not.toContain('Capacity in the year')
    expect((await send('DELETE', `/api/reports/pins/${pin.id}`)).body).toEqual({ report: id, postId })
  })

  it('offers no pinning while Governance is off', async () => {
    const id = await save('Seats with no posts', 'none', 'committee-year')
    await setModule('governance', false)
    try {
      expect((await send('GET', `/api/reports/definitions/${id}`)).body.mayPin).toBe(false)
      expect((await send('GET', `/api/reports/pins?report=${id}`)).body.code).toBe('reports.pin.no-posts')
    }
    finally {
      await setModule('governance', true)
    }
  })
})
