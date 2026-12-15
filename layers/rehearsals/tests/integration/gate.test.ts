// The gate proof (part 8, G-1 to G-6; rules B1 to B5, C6): a call and its room booking are saved,
// moved, cancelled and deleted together, and a room Spaces takes away is copied onto the call.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, setAccessProvider, setClock, type Actor } from '#kit'
import { deliver, inContext, rows, testAccess } from '../../../../tests/integration/helpers'
import { makeCall as makeCallService } from '../../server/calls'
import { followRoom } from '../../server/room-state'
import { admin, at, callRow, code, grantedManager, kind, manager, ok, production, ready, req, room, roomBookings } from './stage'

const callBody = (productionId: string, kindTermId: string, where: { bookableId?: string, place?: string }, from: number, to: number) => ({
  productionId, kindTermId, title: 'Act 1 blocking', startsAt: from, endsAt: to, bookableId: where.bookableId ?? null, place: where.place ?? null, notes: null, privateNotes: null,
})

let lead = ''

beforeAll(async () => {
  await ready()
  lead = await grantedManager()
})
afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

describe('saving a call saves its room (G-1, G-2; B1, C6)', () => {
  it('writes the call and a room booking with the call as origin in one save', async () => {
    const { productionId } = await production()
    const { bookableId } = await room()
    const made = ok(await req(manager(), 'POST', '/api/rehearsals/calls', callBody(productionId, await kind(), { bookableId }, at(0, 19), at(0, 22))))
    expect(made.roomState).toBe('confirmed')
    expect(await callRow(made.callId)).toMatchObject({ state: 'draft', room_state: 'confirmed' })
    expect(await roomBookings(made.callId)).toEqual([{ state: 'confirmed', starts_at: at(0, 19), closed_reason: null }])
  })

  it('saves nothing when Spaces refuses the room, and says why with the nearest free time', async () => {
    const { productionId } = await production()
    const { bookableId } = await room()
    const kindId = await kind()
    ok(await req(manager(), 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, { bookableId }, at(1, 19), at(1, 22))))
    const before = (await rows<{ n: number }>('SELECT count(*) AS n FROM rehearsals_calls'))[0]!.n
    const refused = await req(manager(), 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, { bookableId }, at(1, 20), at(1, 21)))
    expect(code(refused)).toBe('rehearsals.room')
    expect(refused.body.detail).toMatchObject({ spaces: 'spaces.clash', nearestStartsAt: expect.any(String) })
    expect((await rows<{ n: number }>('SELECT count(*) AS n FROM rehearsals_calls'))[0]!.n).toBe(before)
    expect(await rows('SELECT 1 FROM spaces_bookings WHERE bookable_id = ? AND starts_at = ?', bookableId, at(1, 20))).toEqual([])
  })

  it('books nothing for a call in a place named in words', async () => {
    const { productionId } = await production()
    const made = ok(await req(manager(), 'POST', '/api/rehearsals/calls', callBody(productionId, await kind('fitting'), { place: 'Wardrobe, Portland Building' }, at(2, 18), at(2, 19))))
    expect(await callRow(made.callId)).toMatchObject({ room_state: 'none' })
    expect(await roomBookings(made.callId)).toEqual([])
  })
})

describe('two managers, one room (G-3; B1, Spaces C2)', () => {
  it('saves exactly one of two calls made at once for the same room and time', async () => {
    const [a, b] = [await production(), await production()]
    const { bookableId } = await room()
    const kindId = await kind()
    const units = [createUnit(), createUnit()]
    const [one, two] = [manager(), manager()] as Actor[]
    await inContext(() => makeCallService(units[0]!.view(), one!, callBody(a.productionId, kindId, { bookableId }, at(3, 19), at(3, 21))), one)
    await inContext(() => makeCallService(units[1]!.view(), two!, callBody(b.productionId, kindId, { bookableId }, at(3, 19), at(3, 21))), two)
    const outcomes = await Promise.allSettled(units.map(u => inContext(() => u.commit())))
    expect(outcomes.map(o => o.status).sort()).toEqual(['fulfilled', 'rejected'])
    const calls = await rows('SELECT id FROM rehearsals_calls WHERE production_id IN (?, ?)', a.productionId, b.productionId)
    expect(calls).toHaveLength(1)
    expect(await rows('SELECT origin_id FROM spaces_bookings WHERE bookable_id = ? AND state = \'confirmed\'', bookableId)).toEqual([{ origin_id: (calls[0] as { id: string }).id }])
  })
})

describe('moving a call moves its room (G-4; B2)', () => {
  it('moves the booking with a free time, and changes neither when the new time is taken', async () => {
    const { productionId } = await production()
    const { bookableId } = await room()
    const kindId = await kind()
    const sm = manager()
    ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, { bookableId }, at(4, 14), at(4, 16))))
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, { bookableId }, at(4, 19), at(4, 21))))
    ok(await req(sm, 'PATCH', `/api/rehearsals/calls/${callId}`, { ...callBody(productionId, kindId, { bookableId }, at(4, 18), at(4, 21)), productionId: undefined }))
    expect(await roomBookings(callId)).toEqual([{ state: 'confirmed', starts_at: at(4, 18), closed_reason: null }])
    const taken = await req(sm, 'PATCH', `/api/rehearsals/calls/${callId}`, { ...callBody(productionId, kindId, { bookableId }, at(4, 15), at(4, 17)), productionId: undefined })
    expect(code(taken)).toBe('rehearsals.room')
    expect(await callRow(callId)).toMatchObject({ starts_at: at(4, 18), room_state: 'confirmed' })
    expect(await roomBookings(callId)).toEqual([{ state: 'confirmed', starts_at: at(4, 18), closed_reason: null }])
  })

  it('gives the room up when the call moves to a place in words', async () => {
    const { productionId } = await production()
    const { bookableId } = await room()
    const kindId = await kind()
    const sm = manager()
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, { bookableId }, at(5, 19), at(5, 21))))
    ok(await req(sm, 'PATCH', `/api/rehearsals/calls/${callId}`, { ...callBody(productionId, kindId, { place: 'The bar upstairs' }, at(5, 19), at(5, 21)), productionId: undefined }))
    expect(await callRow(callId)).toMatchObject({ room_state: 'none' })
    expect(await roomBookings(callId)).toEqual([{ state: 'cancelled', starts_at: at(5, 19), closed_reason: 'origin-removed' }])
  })
})

describe('cancelling and deleting give up the room (G-5; B3)', () => {
  it('cancels the room booking of a cancelled published call and of a deleted draft', async () => {
    const { productionId } = await production()
    const { bookableId } = await room()
    const kindId = await kind()
    const sm = manager()
    const published = ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, { bookableId }, at(6, 19), at(6, 21)))).callId
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${published}/publish`, {}))
    expect(code(await req(sm, 'POST', `/api/rehearsals/calls/${published}/cancel`, { note: '' }))).toBe('core.input.invalid')
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${published}/cancel`, { note: 'The director is unwell.' }))
    expect(await callRow(published)).toMatchObject({ state: 'cancelled' })
    expect(await roomBookings(published)).toEqual([{ state: 'cancelled', starts_at: at(6, 19), closed_reason: 'origin-removed' }])

    const draft = ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, { bookableId }, at(7, 19), at(7, 21)))).callId
    ok(await req(sm, 'DELETE', `/api/rehearsals/calls/${draft}`, {}))
    expect(await callRow(draft)).toBeUndefined()
    expect(await roomBookings(draft)).toEqual([{ state: 'cancelled', starts_at: at(7, 19), closed_reason: 'origin-removed' }])
    expect(await rows('SELECT 1 FROM spaces_bookings WHERE origin_id IN (?, ?) AND state IN (\'requested\', \'confirmed\')', published, draft)).toEqual([])
  })

  it('says on each cancellation whether another call of its kind still stands, for Productions\' tasks (PD-18)', async () => {
    const { productionId } = await production()
    const kindId = await kind()
    const sm = manager()
    const made = async (day: number) => {
      const id = ok(await req(sm, 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, { place: 'The studio' }, at(day, 19), at(day, 21)))).callId
      ok(await req(sm, 'POST', `/api/rehearsals/calls/${id}/publish`, {}))
      return id as string
    }
    const [first, second] = [await made(8), await made(9)]
    const remains = async (callId: string) => JSON.parse((await rows<{ payload: string }>('SELECT payload FROM core_events WHERE name = \'rehearsals.call.cancelled\' AND record_id = ?', callId))[0]!.payload).kindRemains
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${first}/cancel`, { note: 'Snow.' }))
    expect(await remains(first)).toBe(true)
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${second}/cancel`, { note: 'Snow again.' }))
    expect(await remains(second)).toBe(false)
  })
})

describe('a room Spaces takes away (G-6; B4, B5)', () => {
  it('marks the call lost, bumped, tells its managers once and the people called nothing', async () => {
    const { productionId } = await production()
    const { bookableId, venueId, spaceId } = await room()
    const { callId } = ok(await req(manager(), 'POST', '/api/rehearsals/calls', callBody(productionId, await kind(), { bookableId }, at(8, 19), at(8, 21))))
    const show = ok(await req(admin, 'POST', `/api/core/productions/${productionId}/performances`, { venueId, spaceId, startsAt: at(8, 19) }))
    ok(await req(admin, 'POST', `/api/core/performances/${show.id}/schedule`, {}))
    await deliver()
    await deliver()
    expect(await callRow(callId)).toMatchObject({ room_state: 'lost', room_lost_reason: 'bumped' })
    await inContext(async () => {
      const unit = createUnit()
      await followRoom(unit.view(), callId)
      await unit.commit()
    })
    expect(await rows('SELECT account_id FROM core_notifications WHERE type_key = \'rehearsals.manager.room-lost\'')).toEqual([{ account_id: lead }])
    expect(await rows('SELECT count(*) AS n FROM core_events WHERE name = \'rehearsals.call.room-lost\' AND record_id = ?', callId)).toEqual([{ n: 1 }])
  })

  it('copies a room that needs approval as requested, then confirmed once decided (I-8, B4)', async () => {
    const { productionId } = await production()
    const { bookableId } = await room()
    await rows('UPDATE spaces_bookables SET approval = \'always\' WHERE id = ?', bookableId)
    const { callId, roomState } = ok(await req(manager(), 'POST', '/api/rehearsals/calls', callBody(productionId, await kind(), { bookableId }, at(9, 19), at(9, 21))))
    expect(roomState).toBe('requested')
    const { decideConfirm } = await import('../../../spaces/server/decisions')
    const id = (await rows<{ id: string }>('SELECT id FROM spaces_bookings WHERE origin_id = ?', callId))[0]!.id
    await inContext(async () => {
      const unit = createUnit()
      await decideConfirm(unit.view(), id, lead, { note: null, reference: null })
      await unit.commit()
    })
    await deliver()
    expect(await callRow(callId)).toMatchObject({ room_state: 'confirmed', room_lost_reason: null })
  })
})
