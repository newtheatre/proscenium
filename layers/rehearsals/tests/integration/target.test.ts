// Rehearsal call from Find a time (rule F3, T-AV-22): offered to the production's schedule managers for
// its units only; the slot becomes a draft call with the units in it, and a decided poll keeps the call.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setAccessProvider, setClock } from '#kit'
import { call, person, rows, server, testAccess } from '../../../../tests/integration/helpers'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import offered from '../../../availability/server/api/availability/targets/index.get'
import openPost from '../../../availability/server/api/availability/targets/[id]/open.post'
import { at, castMember, kind, ok, positions, production, ready } from './stage'

const app = server({
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
  'GET /api/availability/targets': offered,
  'POST /api/availability/targets/:id/open': openPost,
})
const sm = person(['rehearsals.schedule.manage', 'spaces.booking.request', 'availability.find.use', 'productions.team.manage'])
const outsider = person(['availability.find.use'])
async function req<T = any>(method: string, path: string, body?: unknown, actor = sm): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

beforeAll(async () => {
  await ready()
  await positions()
  await kind()
  // Groups ask by account, as in production, so the manager's grants must follow the account.
  setAccessProvider({ ...testAccess, grants: async actor => (actor.accountId === sm.accountId ? sm.grants : actor.grants ?? []) as never })
})
afterAll(() => {
  setClock(undefined)
  setAccessProvider(testAccess)
})

describe('a rehearsal call from a found time (F3)', () => {
  it('is offered for one production\'s units to its managers, and opens a draft call with the units', async () => {
    const { productionId } = await production()
    const ann = await castMember(productionId, 'Ann')
    const { unitId } = ok(await req('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '2.1' }))
    ok(await req('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: [{ accountId: ann, part: null }] }))
    const groups = `groupIds=rehearsals.unit:${unitId}`

    expect(ok(await req('GET', `/api/availability/targets?${groups}`)).targets).toContainEqual({ id: 'rehearsals.call', label: 'Rehearsal call' })
    expect(ok(await req('GET', `/api/availability/targets?${groups}`, undefined, outsider)).targets).not.toContainEqual(expect.objectContaining({ id: 'rehearsals.call' }))
    expect(ok(await req('GET', '/api/availability/targets?groupIds=crews:x')).targets).not.toContainEqual(expect.objectContaining({ id: 'rehearsals.call' }))

    const { link } = ok(await req('POST', '/api/availability/targets/rehearsals.call/open', { date: '2026-12-09', start: 1140, end: 1320, title: 'Act 2 blocking', groupIds: [`rehearsals.unit:${unitId}`], accountIds: [] }))
    const [made] = await rows<{ id: string, state: string, title: string, starts_at: number, ends_at: number, place: string }>('SELECT id, state, title, starts_at, ends_at, place FROM rehearsals_calls WHERE production_id = ?', productionId)
    expect(made).toMatchObject({ state: 'draft', title: 'Act 2 blocking', starts_at: at(1, 19), ends_at: at(1, 22), place: 'To be arranged' })
    expect(await rows('SELECT unit_id FROM rehearsals_call_units WHERE call_id = ?', made!.id)).toEqual([{ unit_id: unitId }])
    expect(link).toMatch(new RegExp(`\\?tab=rehearsals\\.rehearsals&week=2026-12-09&call=${made!.id}$`))
  })

  it('takes a production\'s team too, naming its people directly', async () => {
    const { productionId } = await production()
    const ann = await castMember(productionId, 'Ann')
    const team = `productions.team:${productionId}`
    expect(ok(await req('GET', `/api/availability/targets?groupIds=${team}`)).targets).toContainEqual({ id: 'rehearsals.call', label: 'Rehearsal call' })
    const opened = await req('POST', '/api/availability/targets/rehearsals.call/open', { date: '2026-12-10', start: 1140, end: 1260, title: null, groupIds: [team], accountIds: [] })
    expect(opened.status, JSON.stringify(opened.body)).toBe(200)
    const [made] = await rows<{ id: string }>('SELECT id FROM rehearsals_calls WHERE production_id = ?', productionId)
    expect(await rows('SELECT account_id, source FROM rehearsals_call_people WHERE call_id = ?', made!.id)).toEqual([{ account_id: ann, source: expect.any(String) }])
  })
})
