// Productions' gate (part 8, team and facts): the seeded positions, a team row per person per position,
// a core credit for every current member written in the same unit, and the three facts from stored dates.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, fact, newId, today } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import createProduction from '../../../core/server/api/core/productions/index.post'
import { listTerms } from '../../../core/server/vocabularies/service'
import { env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import positionsGet from '../../server/api/productions/positions/index.get'
import positionsPost from '../../server/api/productions/positions/index.post'
import positionPatch from '../../server/api/productions/positions/[id].patch'
import teamGet from '../../server/api/productions/[id]/team/index.get'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import memberPatch from '../../server/api/productions/[id]/team/[member]/index.patch'
import leavePost from '../../server/api/productions/[id]/team/[member]/leave.post'
import { listTeam, teamPositionsOf } from '../../server/services'

const handle = server({
  'POST /api/core/productions': createProduction,
  'GET /api/productions/positions': positionsGet,
  'POST /api/productions/positions': positionsPost,
  'PATCH /api/productions/positions/:id': positionPatch,
  'GET /api/productions/:id/team': teamGet,
  'POST /api/productions/:id/team': teamPost,
  'PATCH /api/productions/:id/team/:member': memberPatch,
  'POST /api/productions/:id/team/:member/leave': leavePost,
})
const manager = person(['core.production.create', 'core.production.edit', 'productions.team.manage', 'productions.position.manage'])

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
async function production(): Promise<string> {
  const { status, body } = await req('POST', '/api/core/productions', { title: `Team ${++n}`, kind: 'own' })
  expect(status).toBe(200)
  return body.id
}

const seedPositions = () => inContext(async () => {
  const unit = createUnit()
  await seed({ payload: { moduleId: 'productions' } } as never, unit.view())
  await unit.commit()
})
const position = async (name: string) => (await rows<{ id: string }>('SELECT id FROM productions_positions WHERE name = ? AND archived_at IS NULL', name))[0]!.id
const holds = (name: string, accountId: string, productionId: string) => inContext(() => fact(name, person([], { accountId }), ['core.production', productionId]))
const add = (productionId: string, body: object) => req('POST', `/api/productions/${productionId}/team`, body)
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

beforeAll(async () => {
  await setModule('productions', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
  await seedPositions()
})
beforeEach(() => resetRateLimits())

describe('positions (PD-01)', () => {
  it('seeds the fifteen positions once, in production departments', async () => {
    await seedPositions()
    const { status, body } = await req('GET', '/api/productions/positions')
    expect(status).toBe(200)
    expect(body.positions.filter((p: any) => !p.archived)).toHaveLength(15)
    expect(body.positions.filter((p: any) => p.lead).map((p: any) => p.name).sort()).toEqual(['Director', 'Producer', 'Production manager', 'Stage manager'])
    expect(body.departments).toHaveLength(12)
    expect(body.positions.find((p: any) => p.name === 'Cast member')).toMatchObject({ perCharacter: true, departmentSlug: 'cast' })
  })

  it('adds, renames, archives and restores a position; a taken name or an organisation department refuses', async () => {
    const departments = await inContext(() => listTerms('core.department'))
    const sound = departments.find(t => t.slug === 'sound')!.id
    const made = await req('POST', '/api/productions/positions', { name: 'Sound operator', departmentTermId: sound })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect((await req('POST', '/api/productions/positions', { name: 'Sound operator', departmentTermId: sound })).body.code).toBe('productions.position.name-taken')
    const bar = departments.find(t => t.slug === 'bar')!.id
    expect((await req('POST', '/api/productions/positions', { name: 'Bar lead', departmentTermId: bar })).body.code).toBe('productions.position.department')
    expect((await req('PATCH', `/api/productions/positions/${made.body.id}`, { archived: true })).status).toBe(200)
    const again = await req('POST', '/api/productions/positions', { name: 'Sound operator', departmentTermId: sound })
    expect(again.status).toBe(200)
    expect((await req('PATCH', `/api/productions/positions/${made.body.id}`, { archived: false })).body.code).toBe('productions.position.name-taken')
  })
})

describe('the team and its credits (PD-02)', () => {
  it('lets one person be Director and Cast member: two rows, both listed, one fact answer', async () => {
    const p = await production()
    const ada = await account('Ada Lane')
    expect((await add(p, { accountId: ada, positionId: await position('Director'), credit: true })).status).toBe(200)
    expect((await add(p, { accountId: ada, positionId: await position('Cast member'), characterName: 'Hamlet', credit: true })).status).toBe(200)
    const team = await inContext(() => listTeam(p))
    expect(team.map(m => [m.name, m.positionName, m.characterName])).toEqual([['Ada Lane', 'Director', null], ['Ada Lane', 'Cast member', 'Hamlet']])
    expect(await holds('productions.team-member', ada, p)).toBe(true)
    expect(await holds('productions.team-lead', ada, p)).toBe(true)
    expect((await inContext(() => teamPositionsOf(ada))).map(h => h.positionName)).toEqual(['Director', 'Cast member'])
  })

  it('refuses the same position twice while current, and a cast position without a character', async () => {
    const p = await production()
    const ben = await account('Ben Holt')
    const director = await position('Director')
    expect((await add(p, { accountId: ben, positionId: director })).status).toBe(200)
    expect((await add(p, { accountId: ben, positionId: director })).body.code).toBe('productions.already-on-team')
    const cast = await add(p, { accountId: ben, positionId: await position('Cast member') })
    expect(cast.body.code).toBe('productions.team.character-needed')
    expect(cast.body.fields).toHaveProperty('characterName')
    expect(await rows('SELECT id FROM productions_team_members WHERE production_id = ?', p)).toHaveLength(1)
  })

  it('writes a hidden credit when "Credit as" is unticked, and a public one with the position\'s words when ticked', async () => {
    const p = await production()
    const [cy, di] = [await account('Cy Ford'), await account('Di Moss')]
    const hidden = await add(p, { accountId: cy, positionId: await position('Lighting designer'), credit: false })
    const shown = await add(p, { accountId: di, positionId: await position('Cast member'), characterName: 'Ophelia', credit: true })
    const credit = (id: string) => rows<{ visibility: string, role: string, slug: string, account_id: string }>(
      'SELECT c.visibility, c.role, t.slug, c.account_id FROM core_production_credits c JOIN core_terms t ON t.id = c.section_term_id WHERE c.id = ?', id)
    expect(await credit(hidden.body.creditId)).toEqual([{ visibility: 'hidden', role: 'Lighting designer', slug: 'creative-team', account_id: cy }])
    expect(await credit(shown.body.creditId)).toEqual([{ visibility: 'public', role: 'Ophelia', slug: 'cast', account_id: di }])
    expect(await holds('core.production-team', cy, p)).toBe(true)
  })

  it('writes the credit in the same unit: when core refuses it, there is no team row either', async () => {
    const p = await production()
    const band = (await inContext(() => listTerms('core.credit-section'))).find(t => t.slug === 'band')!.id
    const music = (await inContext(() => listTerms('core.department'))).find(t => t.slug === 'music')!.id
    const keys = await req('POST', '/api/productions/positions', { name: 'Keys', departmentTermId: music, creditSectionTermId: band })
    await env.DB.prepare('UPDATE core_terms SET retired_at = 1 WHERE id = ?').bind(band).run()
    try {
      const ed = await account('Ed Pike')
      expect((await add(p, { accountId: ed, positionId: keys.body.id })).status).toBe(409)
      expect(await rows('SELECT id FROM productions_team_members WHERE production_id = ?', p)).toEqual([])
      expect(await rows('SELECT id FROM core_production_credits WHERE production_id = ?', p)).toEqual([])
    }
    finally {
      await env.DB.prepare('UPDATE core_terms SET retired_at = NULL WHERE id = ?').bind(band).run()
    }
  })

  it('changes the position and the credit follows; leaving keeps the row and the credit unless asked', async () => {
    const p = await production()
    const [fay, gus] = [await account('Fay Rowe'), await account('Gus Hart')]
    const asm = await add(p, { accountId: fay, positionId: await position('Assistant stage manager') })
    expect((await req('PATCH', `/api/productions/${p}/team/${asm.body.teamMemberId}`, { positionId: await position('Deputy stage manager') })).status).toBe(200)
    expect(await rows('SELECT role FROM core_production_credits WHERE id = ?', asm.body.creditId)).toEqual([{ role: 'Deputy stage manager' }])
    const left = await req('POST', `/api/productions/${p}/team/${asm.body.teamMemberId}/leave`, {})
    expect(left.body).toEqual({ noLead: true })
    expect(await rows('SELECT id FROM core_production_credits WHERE id = ?', asm.body.creditId)).toHaveLength(1)
    const sm = await add(p, { accountId: gus, positionId: await position('Stage manager') })
    await req('POST', `/api/productions/${p}/team/${sm.body.teamMemberId}/leave`, { removeCredit: true })
    expect(await rows('SELECT id FROM core_production_credits WHERE id = ?', sm.body.creditId)).toEqual([])
    const { body } = await req('GET', `/api/productions/${p}/team`)
    expect(body.current).toEqual([])
    expect(body.left.map((m: any) => m.name).sort()).toEqual(['Fay Rowe', 'Gus Hart'])
  })

  it('refuses without productions.team.manage', async () => {
    const p = await production()
    const hal = await account('Hal Webb')
    expect((await req('POST', `/api/productions/${p}/team`, { accountId: hal, positionId: await position('Director') }, person(['productions.team.view']))).status).toBe(403)
  })
})

describe('the team facts (PD-03)', () => {
  it('gives lead and stage management only from those positions', async () => {
    const p = await production()
    const [ivy, jo] = [await account('Ivy Shaw'), await account('Jo Kent')]
    await add(p, { accountId: ivy, positionId: await position('Lighting designer') })
    await add(p, { accountId: jo, positionId: await position('Deputy stage manager') })
    expect([await holds('productions.team-member', ivy, p), await holds('productions.team-lead', ivy, p), await holds('productions.stage-management', ivy, p)]).toEqual([true, false, false])
    expect([await holds('productions.team-lead', jo, p), await holds('productions.stage-management', jo, p)]).toEqual([false, true])
  })

  it('ends after leaving, and after core\'s standing period once the run is over', async () => {
    const p = await production()
    const [kit, lou] = [await account('Kit Bell'), await account('Lou Park')]
    const on = await inContext(() => today())
    const kits = await add(p, { accountId: kit, positionId: await position('Stage manager'), joinedOn: shift(on, -3) })
    await add(p, { accountId: lou, positionId: await position('Producer') })
    await req('POST', `/api/productions/${p}/team/${kits.body.teamMemberId}/leave`, { leftOn: shift(on, -1) })
    for (const name of ['productions.team-member', 'productions.team-lead', 'productions.stage-management']) expect(await holds(name, kit, p)).toBe(false)
    expect(await holds('productions.team-lead', lou, p)).toBe(true)
    await env.DB.prepare('UPDATE core_productions SET last_ends_at = ? WHERE id = ?').bind(Date.now() - 400 * 86_400_000, p).run()
    expect(await holds('productions.team-lead', lou, p)).toBe(false)
  })
})
