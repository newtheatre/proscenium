// Training needed for a position (PD-42): a warning in the form and a flag for leads, never a refusal;
// a source switched off counts as met. The seats fixture stands in for Training's source.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import createProduction from '../../../core/server/api/core/productions/index.post'
import { members } from '../../../../tests/fixtures/modules/seats/server/contributions/core.requirement/seats'
import { env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import positionsGet from '../../server/api/productions/positions/index.get'
import positionPatch from '../../server/api/productions/positions/[id].patch'
import teamGet from '../../server/api/productions/[id]/team/index.get'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import trainingGet from '../../server/api/productions/[id]/team/training.get'

const handle = server({
  'POST /api/core/productions': createProduction,
  'GET /api/productions/positions': positionsGet,
  'PATCH /api/productions/positions/:id': positionPatch,
  'GET /api/productions/:id/team': teamGet,
  'POST /api/productions/:id/team': teamPost,
  'GET /api/productions/:id/team/training': trainingGet,
})
const manager = person(['core.production.create', 'core.production.edit', 'productions.team.manage', 'productions.position.manage', 'seats.members.look-up'])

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
const position = async (name: string) => (await rows<{ id: string }>('SELECT id FROM productions_positions WHERE name = ? AND archived_at IS NULL', name))[0]!.id

beforeAll(async () => {
  await setModule('productions', true)
  await setModule('seats', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await seed({ payload: { moduleId: 'productions' } } as never, unit.view())
    await unit.commit()
  })
})
beforeEach(() => {
  resetRateLimits()
  members.clear()
})

describe('training needed for a position (PD-42)', () => {
  it('warns and flags someone who lacks it, adds them anyway, and clears once they meet it', async () => {
    const lx = await position('Lighting designer')
    expect((await req('PATCH', `/api/productions/positions/${lx}`, { requirements: ['seats:member'] })).status).toBe(200)
    const p = (await req('POST', '/api/core/productions', { title: 'Training check', kind: 'own' })).body.id
    const fay = await account('Fay Untrained')
    const warned = await req('GET', `/api/productions/${p}/team/training?accountId=${fay}&positionId=${lx}`)
    expect(warned.body.gaps).toEqual([{ ref: 'seats:member', label: 'A current member', reason: 'We could not find that membership.', remedy: null }])
    const added = await req('POST', `/api/productions/${p}/team`, { accountId: fay, positionId: lx })
    expect(added.status).toBe(200)
    const page = await req('GET', `/api/productions/${p}/team`)
    expect(page.body.training[added.body.teamMemberId]).toHaveLength(1)
    members.add(fay)
    expect((await req('GET', `/api/productions/${p}/team`)).body.training).toEqual({})
  })

  it('flags nothing while the source is off, and an archive leaves the requirements and lead as they were', async () => {
    const sm = await position('Stage manager')
    await req('PATCH', `/api/productions/positions/${sm}`, { requirements: ['seats:member'] })
    await req('PATCH', `/api/productions/positions/${sm}`, { archived: true })
    await req('PATCH', `/api/productions/positions/${sm}`, { archived: false })
    expect(await rows('SELECT lead, requirements FROM productions_positions WHERE id = ?', sm)).toEqual([{ lead: 1, requirements: '["seats:member"]' }])
    await setModule('seats', false)
    const p = (await req('POST', '/api/core/productions', { title: 'Training off', kind: 'own' })).body.id
    const gil = await account('Gil Anyone')
    expect((await req('GET', `/api/productions/${p}/team/training?accountId=${gil}&positionId=${sm}`)).body.gaps).toEqual([])
    await req('POST', `/api/productions/${p}/team`, { accountId: gil, positionId: sm })
    expect((await req('GET', `/api/productions/${p}/team`)).body.training).toEqual({})
    await setModule('seats', true)
    await req('PATCH', `/api/productions/positions/${sm}`, { requirements: [] })
  })
})
