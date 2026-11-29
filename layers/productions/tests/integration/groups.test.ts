// Productions' groups for Availability (part 4): the current team, a department and a position, who
// is in each, who may plan for them, and a person's own groups.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, useDb } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import createProduction from '../../../core/server/api/core/productions/index.post'
import { env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import leavePost from '../../server/api/productions/[id]/team/[member]/leave.post'
import team from '../../server/contributions/availability.group/team'
import department from '../../server/contributions/availability.group/department'
import position from '../../server/contributions/availability.group/position'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/productions/:id/team': teamPost,
  'POST /api/productions/:id/team/:member/leave': leavePost,
})
const manager = person(['core.production.create', 'core.production.edit', 'productions.team.manage'])

async function req<T = any>(method: string, path: string, body?: object): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(manager), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, Date.now()).run()
  return id
}

const positionOf = async (name: string) => (await rows<{ id: string, slug: string }>('SELECT p.id, d.slug FROM productions_positions p JOIN core_terms d ON d.id = p.department_term_id WHERE p.name = ? AND p.archived_at IS NULL', name))[0]!
const members = (contribution: { members: (id: string) => unknown }, id: string) =>
  inContext(async () => (await useDb().all<{ id: string }>(await contribution.members(id) as never)).map(r => r.id).sort())

let titled = 0
async function show() {
  const { body } = await req('POST', '/api/core/productions', { title: `Groups ${++titled}`, kind: 'own' })
  const [director, cast, lx] = [await positionOf('Director'), await positionOf('Cast member'), await positionOf('Lighting designer')]
  const [ada, ben, cy] = [await account('Ada'), await account('Ben'), await account('Cy')]
  const added = async (accountId: string, positionId: string, extra = {}) => {
    const res = await req('POST', `/api/productions/${body.id}/team`, { accountId, positionId, ...extra })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    return res.body.teamMemberId as string
  }
  await added(ada, director.id)
  const benRow = await added(ben, cast.id, { characterName: 'Hamlet' })
  await added(cy, lx.id)
  return { id: body.id as string, title: `Groups ${titled}`, ada, ben, cy, director, cast, lx, benRow }
}

beforeAll(async () => {
  resetRateLimits()
  await setModule('productions', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await seed({ payload: { moduleId: 'productions' } } as never, unit.view())
    await unit.commit()
  })
})

describe('Availability groups (part 4)', () => {
  it('has the current team, one department and one position as members, leaving out who has left', async () => {
    const s = await show()
    expect(await members(team, `productions.team:${s.id}`)).toEqual([s.ada, s.ben, s.cy].sort())
    expect(await members(department, `productions.department:${s.id}:${s.lx.slug}`)).toEqual([s.cy])
    expect(await members(position, `productions.position:${s.id}:${s.cast.id}`)).toEqual([s.ben])
    expect((await req('POST', `/api/productions/${s.id}/team/${s.benRow}/leave`, {})).status).toBe(200)
    expect(await members(team, `productions.team:${s.id}`)).toEqual([s.ada, s.cy].sort())
    expect(await members(team, 'productions.team:')).toEqual([])
  })

  it('lets the production\'s lead plan for its groups, and no one else on the team', async () => {
    const s = await show()
    expect(await inContext(() => team.canPlan(s.ada, `productions.team:${s.id}`))).toBe(true)
    expect(await inContext(() => position.canPlan(s.ada, `productions.position:${s.id}:${s.cast.id}`))).toBe(true)
    expect(await inContext(() => team.canPlan(s.ben, `productions.team:${s.id}`))).toBe(false)
    expect(await inContext(() => team.canPlan(s.ada, `productions.position:${s.id}:${s.cast.id}`))).toBe(false)
    const listed = await inContext(() => department.list(s.ada))
    expect(listed.filter(g => g.id.includes(s.id)).map(g => g.label).sort()).toEqual(expect.arrayContaining([expect.stringContaining(s.title)]))
    expect(await inContext(() => team.list(s.ben))).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: `productions.team:${s.id}` })]))
  })

  it('leaves out a production long over, and one withdrawn', async () => {
    const [over, withdrawn] = [await show(), await show()]
    await rows('UPDATE core_productions SET last_ends_at = 1 WHERE id = ?', over.id)
    await rows('UPDATE core_productions SET state = \'withdrawn\' WHERE id = ?', withdrawn.id)
    const ids = (await inContext(() => team.groupsOf(over.ada))).map(g => g.id)
    expect(ids).not.toContain(`productions.team:${over.id}`)
    expect(await members(team, `productions.team:${over.id}`)).toEqual([])
    expect(await members(position, `productions.position:${over.id}:${over.cast.id}`)).toEqual([])
    expect((await inContext(() => team.list(withdrawn.ada))).map(g => g.id)).not.toContain(`productions.team:${withdrawn.id}`)
    expect(await members(team, `productions.team:${withdrawn.id}`)).toEqual([])
  })

  it('names a person\'s own groups, with who plans for them', async () => {
    const s = await show()
    expect(await inContext(() => team.groupsOf(s.ben))).toEqual(expect.arrayContaining([{ id: `productions.team:${s.id}`, label: s.title, plannedBy: 'The production\'s leads' }]))
    expect(await inContext(() => position.groupsOf(s.ben))).toEqual(expect.arrayContaining([{ id: `productions.position:${s.id}:${s.cast.id}`, label: `${s.title}: Cast member`, plannedBy: 'The production\'s leads' }]))
  })
})
