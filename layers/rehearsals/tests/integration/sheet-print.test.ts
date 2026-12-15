// The printable call sheet (P6; RH-35): an issued sheet's days with every call in them in time order,
// each with its running order and who is called, for anyone who may view the schedule and nobody else.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, person, server } from '../../../../tests/integration/helpers'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import issue from '../../server/api/rehearsals/productions/[id]/sheets.post'
import printSheet from '../../server/api/rehearsals/productions/[id]/sheets/[number].get'
import readSchedule from '../../server/api/rehearsals/productions/[id]/schedule.get'
import { NOV_24, at, castMember, kind, manager, ok, positions, production, ready, req } from './stage'

const more = server({
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
  'POST /api/rehearsals/productions/:id/sheets': issue,
  'GET /api/rehearsals/productions/:id/sheets/:number': printSheet,
  'GET /api/rehearsals/productions/:id/schedule': readSchedule,
})
const sm = manager()
async function m<T = any>(method: string, path: string, body?: unknown, actor = sm): Promise<{ status: number, body: T }> {
  const response = await call(more, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const callBody = (productionId: string, kindTermId: string, day: number, title: string, extra: Record<string, unknown> = {}) => ({
  productionId, kindTermId, title, startsAt: at(day, 19), endsAt: at(day, 22), bookableId: null, place: 'The studio', notes: 'Bring scripts', privateNotes: 'Director late', ...extra,
})

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(() => setClock(undefined))

describe('the printable call sheet (P6; RH-35)', () => {
  it('lays out the sheet\'s days with each call, its running order and who is called, and keeps private notes off it', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const [ann, ben] = [await castMember(productionId, 'Ann Able'), await castMember(productionId, 'Ben Baker')]
    const { unitId } = ok(await m('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '1.1', name: 'The shipwreck' }))
    ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: [{ accountId: ann, part: null }] }))
    ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 1, 'Act 1 blocking'), units: [{ unitId, atLocal: '19:00' }], people: [{ accountId: ben, fromAt: at(1, 20), untilAt: null }] }))
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, 0, 'Read-through')))
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, 9, 'Not on this sheet')))
    const sheet = ok(await m('POST', `/api/rehearsals/productions/${productionId}/sheets`, { coversFrom: '2026-12-08', coversTo: '2026-12-14', message: 'Here is week one.' }))

    const printed = ok(await m('GET', `/api/rehearsals/productions/${productionId}/sheets/${sheet.number}`))
    expect(printed.sheet).toMatchObject({ number: sheet.number, coversFrom: '2026-12-08', coversTo: '2026-12-14', message: 'Here is week one.' })
    expect(printed.production).toMatchObject({ id: productionId })
    expect(printed.calls.map((c: { title: string }) => c.title)).toEqual(['Read-through', 'Act 1 blocking'])
    const blocking = printed.calls[1]
    expect(blocking).toMatchObject({ kind: 'Rehearsal', place: 'The studio', notes: 'Bring scripts', state: 'published', units: [{ label: '1.1', name: 'The shipwreck', atLocal: '19:00' }] })
    expect(blocking.people).toEqual([{ name: 'Ann Able', fromAt: null, untilAt: null }, { name: 'Ben Baker', fromAt: at(1, 20), untilAt: null }])
    expect(JSON.stringify(printed)).not.toContain('Director late')

    const listed = ok(await m('GET', `/api/rehearsals/productions/${productionId}/schedule`))
    expect(listed.sheets).toEqual([expect.objectContaining({ number: sheet.number, coversFrom: '2026-12-08', coversTo: '2026-12-14' })])

    expect((await m('GET', `/api/rehearsals/productions/${productionId}/sheets/${sheet.number}`, undefined, person([], { accountId: ann }))).status).toBe(403)
    expect((await m('GET', `/api/rehearsals/productions/${productionId}/sheets/99`)).status).toBe(404)
  })
})
