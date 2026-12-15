// The planner's room uses (P1; RH-15): what else takes each room the production rehearses in over the
// week shown, from Occupancy, day by day; the production's own calls are on the board already.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, person, server, setModule } from '../../../../tests/integration/helpers'
import roomUses from '../../server/api/rehearsals/productions/[id]/room-uses.get'
import { NOV_24, at, kind, manager, ok, production, ready, req, room } from './stage'

const more = server({ 'GET /api/rehearsals/productions/:id/room-uses': roomUses })
const sm = manager()
const neighbour = manager()
async function uses<T = any>(productionId: string, week: string, actor = sm): Promise<{ status: number, body: T }> {
  const response = await call(more, 'GET', `/api/rehearsals/productions/${productionId}/room-uses?week=${week}`, { actor, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const callIn = (productionId: string, kindTermId: string, bookableId: string, day: number, from: number, to: number) => ({
  productionId, kindTermId, title: 'Blocking', startsAt: at(day, from), endsAt: at(day, to), bookableId, place: null, notes: null, privateNotes: null,
})

beforeAll(async () => {
  await ready()
  await setModule('occupancy', true)
})
afterAll(() => setClock(undefined))

describe('the room\'s other uses in the planner (RH-15)', () => {
  it('lists what else takes the rooms the week\'s calls and the schedule\'s default room use, leaving out the production\'s own calls', async () => {
    setClock(NOV_24)
    const kindId = await kind()
    const [studio, hall, elsewhere] = [await room(), await room(), await room()]
    const { productionId } = await production()
    ok(await req(sm, 'PUT', `/api/rehearsals/productions/${productionId}/schedule`, { firstDate: '2026-12-01', lastDate: '2026-12-31', defaultBookableId: hall.bookableId }))
    const { productionId: other } = await production()
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callIn(productionId, kindId, studio.bookableId, 0, 19, 22)))
    ok(await req(neighbour, 'POST', '/api/rehearsals/calls', callIn(other, kindId, studio.bookableId, 1, 18, 21)))
    ok(await req(neighbour, 'POST', '/api/rehearsals/calls', callIn(other, kindId, hall.bookableId, 3, 10, 12)))
    ok(await req(neighbour, 'POST', '/api/rehearsals/calls', callIn(other, kindId, elsewhere.bookableId, 1, 10, 12)))
    ok(await req(neighbour, 'POST', '/api/rehearsals/calls', callIn(other, kindId, studio.bookableId, 8, 18, 21)))

    const week = ok(await uses(productionId, '2026-12-07'))
    expect(week.days.map((d: { day: string }) => d.day)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
    const seen = week.days.flatMap((d: { day: string, uses: { bookableId: string, from: number, to: number, kind: string, label: string | null }[] }) =>
      d.uses.map(u => [d.day, u.bookableId, u.from, u.to, u.kind, u.label]))
    expect(seen).toEqual([
      ['2026-12-09', studio.bookableId, at(1, 18), at(1, 21), 'room-booking', 'Purpose rehearsal'],
      ['2026-12-11', hall.bookableId, at(3, 10), at(3, 12), 'room-booking', 'Purpose rehearsal'],
    ])
    expect(week.days[2].uses[0].room).toEqual(expect.any(String))

    expect((await uses(productionId, '12-07')).status).toBe(422)
    expect((await uses(productionId, '2026-12-07', person([]))).status).toBe(403)
  })
})
