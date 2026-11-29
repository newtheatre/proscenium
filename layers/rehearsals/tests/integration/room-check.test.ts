// RH-18 (C6): Spaces' answer for a call's room before saving: free, or taken with the nearest free
// time; a call's own booking is not in its own way, and nothing is booked by asking.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { call, person, rows, server } from '../../../../tests/integration/helpers'
import roomCheck from '../../server/api/rehearsals/calls/room-check.get'
import { NOV_24, at, kind, manager, ok, production, ready, req, room } from './stage'

const more = server({ 'GET /api/rehearsals/calls/room-check': roomCheck })
const sm = manager()
const ask = async (query: Record<string, string | number>, actor = sm) => {
  const response = await call(more, 'GET', `/api/rehearsals/calls/room-check?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`, { actor })
  return { status: response.status, body: await response.json() as any }
}

beforeAll(ready)
afterAll(() => setClock(undefined))

describe('the room check (RH-18)', () => {
  it('says free, then taken with the nearest free time, and leaves a call\'s own booking out of its way', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const { bookableId } = await room()
    const kindTermId = await kind()
    const slot = { productionId, kindTermId, bookableId, startsAt: at(2, 19), endsAt: at(2, 22) }
    expect(ok(await ask(slot))).toMatchObject({ outcome: 'confirm', nearest: null })
    expect(await rows('SELECT 1 FROM spaces_bookings WHERE bookable_id = ?', bookableId)).toEqual([])

    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', {
      productionId, kindTermId, title: null, startsAt: at(2, 19), endsAt: at(2, 22), bookableId, place: null, notes: null, privateNotes: null, people: [],
    }))
    const taken = ok(await ask(slot))
    expect(taken.outcome).toBe('refused')
    expect(taken.nearest.endsAt <= at(2, 19) || taken.nearest.startsAt >= at(2, 22)).toBe(true)
    expect(ok(await ask({ ...slot, callId }))).toMatchObject({ outcome: 'confirm' })
    expect((await ask(slot, person([]))).status).toBe(403)
  })
})
