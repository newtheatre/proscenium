// PD-05 and PD-06 (part 8): My productions lists what I am on now; the workspace opens only for those who
// may see the team; the schedule merges every source by date and names one that fails rather than hiding it.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import { env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import leavePost from '../../server/api/productions/[id]/team/[member]/leave.post'
import mine from '../../server/api/productions/mine.get'
import workspace from '../../server/api/productions/workspace/[slug].get'
import schedule from '../../server/api/productions/[id]/schedule.get'
import { readSources } from '../../server/workspace'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/venues': createVenue,
  'POST /api/productions/:id/team': teamPost,
  'POST /api/productions/:id/team/:member/leave': leavePost,
  'GET /api/productions/mine': mine,
  'GET /api/productions/workspace/:slug': workspace,
  'GET /api/productions/:id/schedule': schedule,
})
const manager = person(['core.production.create', 'core.production.edit', 'core.performance.schedule', 'core.venue.manage', 'productions.team.manage'])

async function req<T = any>(method: string, path: string, body?: object, actor = manager): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, Date.now()).run()
  return id
}
let n = 0
async function production(): Promise<{ id: string, slug: string }> {
  const { body } = await req('POST', '/api/core/productions', { title: `Workspace ${++n}`, kind: 'own' })
  return (await rows<{ id: string, slug: string }>('SELECT id, slug FROM core_productions WHERE id = ?', body.id))[0]!
}
const position = async (name: string) => (await rows<{ id: string }>('SELECT id FROM productions_positions WHERE name = ? AND archived_at IS NULL', name))[0]!.id
const as = (accountId: string) => person([], { accountId })

beforeAll(async () => {
  // Part 6's suggested mapping, as the theatre would have it once the module is switched on.
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'productions.team-member': ['productions.team.view', 'productions.task.view'] }) })
  await setModule('productions', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await seed({ payload: { moduleId: 'productions' } } as never, unit.view())
    await unit.commit()
  })
})
afterAll(() => setAccessProvider(testAccess))
beforeEach(() => resetRateLimits())

describe('My productions and the workspace (PD-05)', () => {
  it('lists the productions I am on now, with my positions, and not one I have left', async () => {
    const [on, off] = [await production(), await production()]
    const mo = await account('Mo Reid')
    await req('POST', `/api/productions/${on.id}/team`, { accountId: mo, positionId: await position('Director') })
    await req('POST', `/api/productions/${on.id}/team`, { accountId: mo, positionId: await position('Cast member'), characterName: 'Puck' })
    const gone = await req('POST', `/api/productions/${off.id}/team`, { accountId: mo, positionId: await position('Producer') })
    await env.DB.prepare('UPDATE productions_team_members SET joined_on = \'1999-12-01\', left_on = \'2000-01-01\' WHERE id = ?').bind(gone.body.teamMemberId).run()
    const { body } = await req('GET', '/api/productions/mine', undefined, as(mo))
    expect(body.productions).toEqual([expect.objectContaining({ id: on.id, positions: ['Director', 'Cast member, Puck'] })])
  })

  it('keeps a finished run\'s dates and lists it after the runs still to come, as over (PD-51)', async () => {
    const [done, coming] = [await production(), await production()]
    const kay = await account('Kay Lowe')
    for (const p of [done, coming]) await req('POST', `/api/productions/${p.id}/team`, { accountId: kay, positionId: await position('Director') })
    const venue = await req('POST', '/api/core/venues', { name: `Workspace venue ${++n}` })
    const add = async (p: { id: string }, startsAt: number) => (await req('POST', `/api/core/productions/${p.id}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt, endsAt: startsAt + 7_200_000, capacity: 100 })).body.id as string
    const past = Date.now() - 3 * 86_400_000
    // A run played out: its performance completed, as core records it after the night.
    await env.DB.prepare('UPDATE core_performances SET state = \'completed\', completed_at = ends_at WHERE id = ?').bind(await add(done, past)).run()
    await env.DB.prepare('UPDATE core_performances SET state = \'scheduled\' WHERE id = ?').bind(await add(coming, Date.now() + 9 * 86_400_000)).run()
    const { body } = await req('GET', '/api/productions/mine', undefined, as(kay))
    expect(body.productions.map((p: any) => [p.id, p.over])).toEqual([[coming.id, false], [done.id, true]])
    expect(body.productions[1]).toMatchObject({ firstStartsAt: past, lastEndsAt: past + 7_200_000 })
  })

  it('opens the workspace for the team and refuses anyone else as if it did not exist', async () => {
    const p = await production()
    const [ned, ola] = [await account('Ned Cole'), await account('Ola Finn')]
    await req('POST', `/api/productions/${p.id}/team`, { accountId: ned, positionId: await position('Stage manager') })
    const open = await req('GET', `/api/productions/workspace/${p.slug}`, undefined, as(ned))
    expect(open.status).toBe(200)
    expect(open.body).toMatchObject({ production: { id: p.id, moved: false }, canSchedule: true, canManage: false })
    expect((await req('GET', `/api/productions/workspace/${p.slug}`)).body.canManage).toBe(true)
    expect(open.body.team.map((m: any) => m.name)).toEqual(['Ned Cole'])
    expect((await req('GET', `/api/productions/workspace/${p.slug}`, undefined, as(ola))).status).toBe(404)
  })
})

describe('the schedule (PD-06)', () => {
  it('lists the production\'s performances by date for the team', async () => {
    const p = await production()
    const pia = await account('Pia Lund')
    await req('POST', `/api/productions/${p.id}/team`, { accountId: pia, positionId: await position('Producer') })
    const venue = await req('POST', '/api/core/venues', { name: `Workspace venue ${n}` })
    for (const day of [5, 3]) {
      const made = await req('POST', `/api/core/productions/${p.id}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt: Date.UTC(2027, 2, day, 19, 30), capacity: 100 })
      expect(made.status, JSON.stringify(made.body)).toBe(200)
    }
    const { status, body } = await req('GET', `/api/productions/${p.id}/schedule?from=2027-03-01&to=2027-03-31`, undefined, as(pia))
    expect(status).toBe(200)
    expect(body.entries.map((e: any) => [e.at, e.kind, e.source])).toEqual([
      [Date.UTC(2027, 2, 3, 19, 30), 'performance', 'productions.performances'],
      [Date.UTC(2027, 2, 5, 19, 30), 'performance', 'productions.performances'],
    ])
    expect((await req('GET', `/api/productions/${p.id}/schedule`, undefined, as(await account('Quin Day')))).status).toBe(403)
  })

  it('merges sources by date, skips one the viewer may not see, and names one that fails', async () => {
    const p = await production()
    const viewer = person(['productions.task.view'])
    const source = (id: string, ability: string, read: () => Promise<{ at: number, title: string, kind: string }[]>) => ({ module: 'test', id, value: { label: `test.${id}`, ability, read } })
    const out = await inContext(() => readSources(viewer, p.id, { from: '2027-01-01', to: '2027-12-31' }, [
      source('calls', 'productions.task.view', async () => [{ at: 300, title: 'Tech', kind: 'call' }, { at: 100, title: 'Read-through', kind: 'call' }]),
      source('loans', 'productions.task.view', async () => [{ at: 200, title: 'Sword due back', kind: 'loan' }]),
      source('secret', 'productions.team.manage', async () => [{ at: 150, title: 'Hidden', kind: 'x' }]),
      source('broken', 'productions.task.view', async () => { throw new Error('down') }),
    ]), viewer)
    expect(out.entries.map(e => e.title)).toEqual(['Read-through', 'Sword due back', 'Tech'])
    expect(out.unavailable).toEqual([{ source: 'test.broken', label: 'test.broken' }])
  })
})
