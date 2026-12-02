// Who is called (I-1 to I-3, I-13; rules C5, U1, U4, U5, N2, V1 to V3): units call their people, others
// are named from the team, a unit's change reaches its drafts at once, and each reader sees their share.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, person, rows, server } from '../../../../tests/integration/helpers'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import lineup from '../../server/api/rehearsals/calls/[id]/lineup.put'
import readSchedule from '../../server/api/rehearsals/productions/[id]/schedule.get'
import { at, castMember, code, env, kind, manager, ok, positions, production, ready, req } from './stage'

const more = server({
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
  'PUT /api/rehearsals/calls/:id/lineup': lineup,
  'GET /api/rehearsals/productions/:id/schedule': readSchedule,
})
const sm = manager()
async function m<T = any>(method: string, path: string, body?: unknown, actor = sm): Promise<{ status: number, body: T }> {
  const response = await call(more, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

const callBody = (productionId: string, kindTermId: string, day: number, extra: Record<string, unknown> = {}) => ({
  productionId, kindTermId, title: null, startsAt: at(day, 19), endsAt: at(day, 22), bookableId: null, place: 'The studio', notes: 'Bring scripts', privateNotes: 'Director late', ...extra,
})
const called = (callId: string) => rows<{ account_id: string, source: string, from_at: number | null }>('SELECT account_id, source, from_at FROM rehearsals_call_people WHERE call_id = ? ORDER BY account_id', callId)

/** A production with unit 1.2 holding three of its cast, and one more cast member outside it. */
async function company() {
  const { productionId } = await production()
  const cast = [await castMember(productionId, 'Hamlet'), await castMember(productionId, 'Ophelia'), await castMember(productionId, 'Laertes')].sort()
  const extra = await castMember(productionId, 'Horatio')
  const { unitId } = ok(await m('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '1.2' }))
  ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: cast.map(accountId => ({ accountId, part: null })) }))
  return { productionId, cast, extra, unitId, kindId: await kind() }
}

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(() => setClock(undefined))

describe('only the team is called (I-1; C5, U4)', () => {
  it('refuses someone off the team, calls a merged alias once, and keeps own times inside the call', async () => {
    const { productionId, extra, kindId } = await company()
    const stranger = newId('acc')
    const refused = await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 0), people: [{ accountId: stranger, fromAt: null, untilAt: null }] })
    expect(code(refused)).toBe('rehearsals.not-on-team')
    expect(refused.body.detail).toMatchObject({ accountIds: stranger })

    const alias = newId('acc')
    await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, merged_into_id, created_at) VALUES (?, \'Horatio (old)\', \'staff\', ?, ?)').bind(alias, extra, Date.now()).run()
    const made = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 0), people: [{ accountId: alias, fromAt: at(0, 20), untilAt: null }, { accountId: extra, fromAt: at(0, 20), untilAt: null }] }))
    expect(await called(made.callId)).toEqual([{ account_id: extra, source: 'added', from_at: at(0, 20) }])

    const outside = await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 1), people: [{ accountId: extra, fromAt: at(1, 18), untilAt: null }] })
    expect(outside.body.detail).toMatchObject({ rule: 'U4' })
  })
})

describe('units call their people (I-2; U1, N2)', () => {
  it('calls a unit\'s people, removes them with it from a draft, and asks first once they have been told', async () => {
    const { productionId, cast, unitId, kindId } = await company()
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 2), units: [{ unitId, atLocal: '19:30' }] }))
    expect((await called(callId)).map(p => [p.account_id, p.source])).toEqual(cast.map(a => [a, 'unit']))
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { units: [] }))
    expect(await called(callId)).toEqual([])

    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { units: [{ unitId, atLocal: null }] }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    const asked = await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { units: [] })
    expect(asked.status).toBe(409)
    expect(code(asked)).toBe('rehearsals.confirm-removal')
    expect(await called(callId)).toHaveLength(3)
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { units: [], confirmRemoval: true }))
    expect(await called(callId)).toEqual([])
    expect((await rows<{ version: number }>('SELECT version FROM rehearsals_calls WHERE id = ?', callId))[0]!.version).toBe(1)
  })
})

describe('own times for a unit\'s people (U4, P2)', () => {
  it('times someone called through a unit without naming them directly, and drops them with the unit', async () => {
    const { productionId, cast, unitId, kindId } = await company()
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 3), units: [{ unitId, atLocal: null }] }))
    const units = [{ unitId, atLocal: null }]
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { units, people: [{ accountId: cast[0], fromAt: at(3, 20), untilAt: null, timesOnly: true }] }))
    expect((await called(callId)).find(p => p.account_id === cast[0])).toEqual({ account_id: cast[0], source: 'unit', from_at: at(3, 20) })
    expect(code(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { units, people: [{ accountId: cast[0], fromAt: at(3, 23), untilAt: null, timesOnly: true }] }))).toBe('rehearsals.rule')
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { units: [], people: [{ accountId: cast[0], fromAt: at(3, 20), untilAt: null, timesOnly: true }] }))
    expect(await called(callId)).toEqual([])
  })
})

describe('changing a unit\'s people (I-3; U5)', () => {
  it('changes its drafts at once and lists its published calls for the manager to bring up to date', async () => {
    const { productionId, cast, extra, unitId, kindId } = await company()
    const draft = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 3), units: [{ unitId, atLocal: null }] })).callId
    const published = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 4), units: [{ unitId, atLocal: null }] })).callId
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${published}/publish`, {}))

    const [dropped, ...kept] = cast
    const changed = ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: [...kept, extra].map(accountId => ({ accountId, part: null })) }))
    expect(changed).toMatchObject({ added: [extra], removed: [dropped], published: [{ callId: published, startsAt: at(4, 19) }] })
    expect((await called(draft)).map(p => p.account_id)).toEqual([...kept, extra].sort())
    expect((await called(published)).map(p => p.account_id)).toEqual(cast)

    expect(code(await m('PUT', `/api/rehearsals/calls/${published}/lineup`, {}))).toBe('rehearsals.confirm-removal')
    ok(await m('PUT', `/api/rehearsals/calls/${published}/lineup`, { confirmRemoval: true }))
    expect((await called(published)).map(p => p.account_id)).toEqual([...kept, extra].sort())
  })
})

describe('named directly and through a unit (lane B\'s review, R8)', () => {
  it('keeps someone named on the call when they leave the unit', async () => {
    const { productionId, cast, unitId, kindId } = await company()
    const draft = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 3), units: [{ unitId, atLocal: null }], people: [{ accountId: cast[0], fromAt: null, untilAt: null }] })).callId
    expect((await called(draft)).find(p => p.account_id === cast[0])?.source).toBe('added')
    ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: cast.slice(1).map(accountId => ({ accountId, part: null })) }))
    ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: cast.map(accountId => ({ accountId, part: null })) }))
    expect((await called(draft)).find(p => p.account_id === cast[0])?.source).toBe('added')
    ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: cast.slice(1).map(accountId => ({ accountId, part: null })) }))
    expect((await called(draft)).map(p => p.account_id)).toEqual(cast)
  })
})

describe('who sees what (I-13; V1 to V3)', () => {
  it('shows the team published calls only, their own under own, and private notes to viewers', async () => {
    const { productionId, cast, extra, unitId, kindId } = await company()
    const ours = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 5), units: [{ unitId, atLocal: null }] })).callId
    const theirs = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 6), people: [{ accountId: extra, fromAt: null, untilAt: null }] })).callId
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, 7)))
    for (const id of [ours, theirs]) ok(await req(sm, 'POST', `/api/rehearsals/calls/${id}/publish`, {}))

    const member = person(['rehearsals.schedule.read'], { accountId: cast[0] })
    const full = ok(await m('GET', `/api/rehearsals/productions/${productionId}/schedule`, undefined, member))
    expect(full.schedule.teamSees).toBe('full')
    expect(full.calls.map((c: any) => c.id)).toEqual([ours, theirs])
    expect(full.calls[0].people).toHaveLength(3)
    expect(full.calls[0]).not.toHaveProperty('privateNotes')

    ok(await req(sm, 'PUT', `/api/rehearsals/productions/${productionId}/schedule`, { firstDate: '2026-12-01', lastDate: '2026-12-31', teamSees: 'own' }))
    const own = ok(await m('GET', `/api/rehearsals/productions/${productionId}/schedule`, undefined, member))
    expect(own.calls.map((c: any) => c.id)).toEqual([ours])
    expect(own.calls[0].people.map((p: any) => p.accountId)).toEqual([cast[0]])

    const viewer = ok(await m('GET', `/api/rehearsals/productions/${productionId}/schedule`))
    expect(viewer.calls).toHaveLength(3)
    expect(viewer.calls[0].privateNotes).toBe('Director late')
    expect((await m('GET', `/api/rehearsals/productions/${productionId}/schedule`, undefined, person([]))).status).toBe(403)
  })
})
