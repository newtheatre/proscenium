// Copy week (P1; RH-16): a week's calls again a week later as drafts, the running order, the people
// named and their own times carried across, each with its own room booking request; cancelled calls stay.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, env, rows, server } from '../../../../tests/integration/helpers'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import cutUnit from '../../server/api/rehearsals/productions/[id]/units/[unit]/index.patch'
import copyWeek from '../../server/api/rehearsals/productions/[id]/weeks/copy.post'
import { NOV_24, at, castMember, code, kind, manager, ok, positions, production, ready, req, room, roomBookings } from './stage'

const more = server({
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
  'PATCH /api/rehearsals/productions/:id/units/:unit': cutUnit,
  'POST /api/rehearsals/productions/:id/weeks/copy': copyWeek,
})
const sm = manager()
async function m<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(more, method, path, { actor: sm, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const callBody = (productionId: string, kindTermId: string, day: number, title: string, extra: Record<string, unknown> = {}) => ({
  productionId, kindTermId, title, startsAt: at(day, 19), endsAt: at(day, 22), bookableId: null, place: 'The studio', notes: 'Bring scripts', privateNotes: null, ...extra,
})
const copies = (productionId: string) => rows<{ id: string, title: string, state: string, starts_at: number, ends_at: number, place: string | null, bookable_id: string | null, notes: string | null }>(
  'SELECT id, title, state, starts_at, ends_at, place, bookable_id, notes FROM rehearsals_calls WHERE production_id = ? AND starts_at >= ? ORDER BY starts_at', productionId, at(6, 0))

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(() => setClock(undefined))

describe('copy week (RH-16)', () => {
  it('makes each call that was not cancelled again a week later as a draft, with its lineup and a room request of its own', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const [ann, ben] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben')]
    const { unitId } = ok(await m('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '1.1' }))
    ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: [{ accountId: ann, part: null }] }))
    const { bookableId } = await room()
    ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 0, 'Blocking'), units: [{ unitId, atLocal: '19:30' }], people: [{ accountId: ben, fromAt: at(0, 20), untilAt: null }] }))
    const roomed = ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, 2, 'In the room', { bookableId, place: null })))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${roomed.callId}/publish`, {}))
    const dropped = ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, 3, 'Called off')))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${dropped.callId}/publish`, {}))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${dropped.callId}/cancel`, { note: 'Snow' }))

    const copied = ok(await m('POST', `/api/rehearsals/productions/${productionId}/weeks/copy`, { from: '2026-12-07' }))
    expect(copied).toMatchObject({ copied: 2 })
    const made = await copies(productionId)
    expect(made.map(c => [c.title, c.state, c.starts_at, c.ends_at])).toEqual([['Blocking', 'draft', at(7, 19), at(7, 22)], ['In the room', 'draft', at(9, 19), at(9, 22)]])
    expect(made[0]).toMatchObject({ place: 'The studio', notes: 'Bring scripts', bookable_id: null })
    expect(await rows('SELECT at_local FROM rehearsals_call_units WHERE call_id = ?', made[0]!.id)).toEqual([{ at_local: '19:30' }])
    expect(await rows('SELECT account_id, source, from_at FROM rehearsals_call_people WHERE call_id = ? ORDER BY source', made[0]!.id)).toEqual([
      { account_id: ben, source: 'added', from_at: at(7, 20) },
      { account_id: ann, source: 'unit', from_at: null },
    ])
    expect(made[1]!.bookable_id).toBe(bookableId)
    expect(await roomBookings(made[1]!.id)).toEqual([expect.objectContaining({ starts_at: at(9, 19) })])
    expect(await roomBookings(roomed.callId)).toEqual([expect.objectContaining({ starts_at: at(2, 19), closed_reason: null })])

    const empty = await m('POST', `/api/rehearsals/productions/${productionId}/weeks/copy`, { from: '2026-11-30' })
    expect([empty.status, code(empty)]).toEqual([422, 'rehearsals.copy.empty'])
  })
  it('skips a call whose copy would already have started, a cut unit and someone who has left, and says so (lane B\'s review, R5)', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const [ann, ben] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben')]
    const { unitId } = ok(await m('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '2.1' }))
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, 0, 'Monday')))
    ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 3, 'Thursday'), units: [{ unitId, atLocal: null }], people: [{ accountId: ann, fromAt: null, untilAt: null }, { accountId: ben, fromAt: null, untilAt: null }] }))
    ok(await m('PATCH', `/api/rehearsals/productions/${productionId}/units/${unitId}`, { state: 'cut' }))
    await env.DB.prepare('UPDATE productions_team_members SET left_on = \'2026-12-08\' WHERE production_id = ? AND account_id = ?').bind(productionId, ben).run()

    setClock(at(8, 12))
    const copied = ok(await m('POST', `/api/rehearsals/productions/${productionId}/weeks/copy`, { from: '2026-12-07' }))
    expect(copied).toMatchObject({ copied: 1, skipped: { started: 1, units: 1, people: 1 } })
    const made = (await copies(productionId)).filter(c => c.starts_at >= at(7, 0))
    expect(made.map(c => [c.title, c.starts_at])).toEqual([['Thursday', at(10, 19)]])
    expect(await rows('SELECT unit_id FROM rehearsals_call_units WHERE call_id = ?', made[0]!.id)).toEqual([])
    expect(await rows('SELECT account_id FROM rehearsals_call_people WHERE call_id = ?', made[0]!.id)).toEqual([{ account_id: ann }])

    setClock(at(11, 12))
    const late = await m('POST', `/api/rehearsals/productions/${productionId}/weeks/copy`, { from: '2026-12-07' })
    expect([late.status, code(late)]).toEqual([422, 'rehearsals.copy.started'])
    setClock(NOV_24)
  })
})
