// The breakdown (RH-08, RH-09; rule U2, part of I-1): units pasted as lines, edited, ordered, cut or
// deleted, and who is in each, from the production's team only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setClock } from '#kit'
import { inContext, person, rows, server, call } from '../../../../tests/integration/helpers'
import seedPositions from '../../../productions/server/listeners/positions'
import breakdown from '../../server/api/rehearsals/productions/[id]/units/index.get'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import importUnits from '../../server/api/rehearsals/productions/[id]/units/import.post'
import orderUnits from '../../server/api/rehearsals/productions/[id]/units/order.put'
import changeUnit from '../../server/api/rehearsals/productions/[id]/units/[unit]/index.patch'
import deleteUnit from '../../server/api/rehearsals/productions/[id]/units/[unit]/index.delete'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import { admin, at, code, env, kind, manager, ok, production, ready, req } from './stage'

const units = server({
  'GET /api/rehearsals/productions/:id/units': breakdown,
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'POST /api/rehearsals/productions/:id/units/import': importUnits,
  'PUT /api/rehearsals/productions/:id/units/order': orderUnits,
  'PATCH /api/rehearsals/productions/:id/units/:unit': changeUnit,
  'DELETE /api/rehearsals/productions/:id/units/:unit': deleteUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
})
const sm = manager()
async function u<T = any>(method: string, path: string, body?: unknown, actor = sm): Promise<{ status: number, body: T }> {
  const response = await call(units, method, `/api/rehearsals/productions${path}`, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

/** An account on the production's team as a cast member. */
async function castMember(productionId: string, name: string): Promise<string> {
  const accountId = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(accountId, name, Date.now()).run()
  const [position] = await rows<{ id: string }>('SELECT id FROM productions_positions WHERE archived_at IS NULL ORDER BY sort LIMIT 1')
  await env.DB.prepare('INSERT INTO productions_team_members (id, production_id, account_id, position_id, joined_on, created_at) VALUES (?, ?, ?, ?, \'2026-11-01\', ?)')
    .bind(newId('ptm'), productionId, accountId, position!.id, Date.now()).run()
  return accountId
}

beforeAll(async () => {
  await ready()
  await inContext(async () => {
    const unit = createUnit()
    await seedPositions({ payload: { moduleId: 'productions' } } as never, unit.view())
    await unit.commit()
  })
})
afterAll(() => setClock(undefined))

describe('breaking the script into units (RH-08)', () => {
  it('makes units from pasted lines, grouped, in order, and skips a label it already has', async () => {
    const { productionId } = await production()
    expect(ok(await u('POST', `/${productionId}/units`, { label: '1.1', name: 'Elsinore battlements' }))).toMatchObject({ unitId: expect.any(String) })
    const made = ok(await u('POST', `/${productionId}/units/import`, { lines: 'Act 1:\n1.1 Elsinore battlements\n1.2 A room of state\nAct 2:\n2.1 Polonius\' house' }))
    expect(made).toEqual({ made: 2, skipped: ['1.1'] })
    const got = ok(await u('GET', `/${productionId}/units`))
    expect(got.units.map((x: any) => [x.label, x.groupLabel])).toEqual([['1.1', null], ['1.2', 'Act 1'], ['2.1', 'Act 2']])
    expect(got.canManage).toBe(true)
    expect(code(await u('POST', `/${productionId}/units`, { label: '1.2' }))).toBe('rehearsals.unit-label-taken')
  })

  it('changes, orders, cuts and deletes units; a label is unique ignoring case', async () => {
    const { productionId } = await production()
    ok(await u('POST', `/${productionId}/units/import`, { lines: '1.1 One\n1.2 Two\n1.3 Three' }))
    const ids = ok(await u('GET', `/${productionId}/units`)).units.map((x: any) => x.id) as string[]
    expect(code(await u('PATCH', `/${productionId}/units/${ids[0]}`, { label: '1.2' }))).toBe('rehearsals.unit-label-taken')
    ok(await u('PATCH', `/${productionId}/units/${ids[0]}`, { name: 'The first', minutes: 12, state: 'cut' }))
    ok(await u('PUT', `/${productionId}/units/order`, { ids: [ids[2], ids[0], ids[1]] }))
    ok(await u('DELETE', `/${productionId}/units/${ids[1]}`, {}))
    const got = ok(await u('GET', `/${productionId}/units`)).units
    expect(got.map((x: any) => [x.label, x.name, x.minutes, x.state])).toEqual([['1.3', 'Three', null, 'active'], ['1.1', 'The first', 12, 'cut']])
  })

  it('refuses a unit used by a call, to be cut instead, and a unit of another production', async () => {
    const { productionId } = await production()
    const other = await production()
    ok(await u('POST', `/${productionId}/units/import`, { lines: '1.1 One' }))
    const [unit] = ok(await u('GET', `/${productionId}/units`)).units
    const made = ok(await req(sm, 'POST', '/api/rehearsals/calls', { productionId, kindTermId: await kind(), title: null, startsAt: at(1, 19), endsAt: at(1, 21), bookableId: null, place: 'Church hall', notes: null, privateNotes: null }))
    await env.DB.prepare('INSERT INTO rehearsals_call_units (call_id, unit_id, sort, created_at) VALUES (?, ?, 0, 1)').bind(made.callId, unit.id).run()
    expect(code(await u('DELETE', `/${productionId}/units/${unit.id}`, {}))).toBe('rehearsals.unit-in-use')
    expect((await u('PATCH', `/${other.productionId}/units/${unit.id}`, { name: 'Elsewhere' })).status).toBe(404)
  })

  it('needs a schedule first, and the ability on the production', async () => {
    const made = ok(await req(admin, 'POST', '/api/core/productions', { title: 'Unscheduled', kind: 'own' }))
    expect(code(await u('POST', `/${made.id}/units/import`, { lines: '1.1 One' }))).toBe('rehearsals.no-schedule')
    expect(ok(await u('GET', `/${made.id}/units`))).toMatchObject({ schedule: null, units: [] })
    const { productionId } = await production()
    expect((await u('GET', `/${productionId}/units`, undefined, person([]))).status).toBe(403)
    expect(ok(await u('GET', `/${productionId}/units`, undefined, person(['rehearsals.schedule.view']))).canManage).toBe(false)
  })
})

describe('who is in each unit (RH-09, U2)', () => {
  it('sets a unit\'s people as a whole set from the team, with the part they play', async () => {
    const { productionId } = await production()
    const [ann, ben] = [await castMember(productionId, 'Ann Hale'), await castMember(productionId, 'Ben Ito')]
    ok(await u('POST', `/${productionId}/units/import`, { lines: '1.1 One' }))
    const [unit] = ok(await u('GET', `/${productionId}/units`)).units
    expect(ok(await u('PUT', `/${productionId}/units/${unit.id}/people`, { people: [{ accountId: ann, part: 'Ophelia' }, { accountId: ben }] }))).toEqual({ added: [ann, ben], removed: [] })
    expect(ok(await u('PUT', `/${productionId}/units/${unit.id}/people`, { people: [{ accountId: ann, part: 'Ophelia' }] }))).toEqual({ added: [], removed: [ben] })
    const got = ok(await u('GET', `/${productionId}/units`))
    expect(got.members).toEqual([{ unitId: unit.id, accountId: ann, part: 'Ophelia' }])
    expect(got.team.map((m: any) => m.accountId).sort()).toEqual([ann, ben].sort())
  })

  it('refuses someone not on the team, naming them, and changes nothing', async () => {
    const { productionId } = await production()
    const ann = await castMember(productionId, 'Ann Hale')
    const stranger = newId('acc')
    ok(await u('POST', `/${productionId}/units/import`, { lines: '1.1 One' }))
    const [unit] = ok(await u('GET', `/${productionId}/units`)).units
    const refused = await u('PUT', `/${productionId}/units/${unit.id}/people`, { people: [{ accountId: ann }, { accountId: stranger }] })
    expect(code(refused)).toBe('rehearsals.not-on-team')
    expect(refused.body.detail ?? refused.body.data?.detail).toEqual({ accountIds: stranger })
    expect(await rows('SELECT 1 FROM rehearsals_unit_people WHERE unit_id = ?', unit.id)).toEqual([])
  })
})
