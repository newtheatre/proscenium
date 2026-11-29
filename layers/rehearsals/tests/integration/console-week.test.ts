// Rehearsals this week (C2): every production's calls in the seven days asked for, read-only, with the
// room state each is in, for whoever may view schedules site-wide and nobody else.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, person, server } from '../../../../tests/integration/helpers'
import week from '../../server/api/rehearsals/week.get'
import { NOV_24, at, kind, manager, ok, positions, production, ready, req, room } from './stage'

const more = server({ 'GET /api/rehearsals/week': week })
async function m<T = any>(path: string, actor = person(['rehearsals.schedule.view'])): Promise<{ status: number, body: T }> {
  const response = await call(more, 'GET', path, { actor, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const callBody = (productionId: string, kindTermId: string, day: number, title: string, extra: Record<string, unknown> = {}) => ({
  productionId, kindTermId, title, startsAt: at(day, 19), endsAt: at(day, 22), bookableId: null, place: 'The studio', notes: null, privateNotes: 'Private', ...extra,
})

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(() => setClock(undefined))

describe('rehearsals this week (C2)', () => {
  it('lists every production\'s calls in the week in time order with the room state, and nothing outside it', async () => {
    setClock(NOV_24)
    const sm = manager()
    const kindId = await kind()
    const [{ productionId: first }, { productionId: second }] = [await production(), await production()]
    const { bookableId } = await room()
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(second, kindId, 1, 'Second, Wednesday')))
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(first, kindId, 0, 'First, Tuesday', { bookableId, place: null })))
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(first, kindId, 7, 'First, next week')))

    const seen = ok(await m('/api/rehearsals/week?from=2026-12-07'))
    const ours = seen.calls.filter((c: { productionId: string }) => [first, second].includes(c.productionId))
    expect(ours.map((c: { title: string }) => c.title)).toEqual(['First, Tuesday', 'Second, Wednesday'])
    expect(ours[0]).toMatchObject({ productionId: first, kind: 'Rehearsal', state: 'draft', roomState: 'confirmed', startsAt: at(0, 19), endsAt: at(0, 22) })
    expect(ours[0].production).toMatch(/^Rehearsing \d+$/)
    expect(ours[0].slug).toEqual(expect.any(String))
    expect(ours[1]).toMatchObject({ place: 'The studio', roomState: 'none' })
    expect(JSON.stringify(seen)).not.toContain('Private')

    expect((await m('/api/rehearsals/week?from=2026-12-07', person([]))).status).toBe(403)
    expect((await m('/api/rehearsals/week?from=soon')).status).toBe(422)
  })
})
