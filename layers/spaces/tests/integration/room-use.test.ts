// Room use for Reports (REP-24, Reports' core.room-use): hours open and hours booked per space over
// any window, whole or by operating day or month, from the room's opening hours less closures.
import { beforeAll, describe, expect, it } from 'vitest'
import { isRefusal, newId, type Actor } from '#kit'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import book from '../../server/api/spaces/bookings/index.post'
import { roomUse } from '../../server/services'
import { HOUR, at, bookable, coreReq, place, purpose, ready } from './stage'

const app = server({ 'POST /api/spaces/bookings': book })
async function ask(actor: Actor, body: unknown): Promise<string> {
  const response = await call(app, 'POST', '/api/spaces/bookings', { actor, body, headers: { 'idempotency-key': newId('req') } })
  const answer = await response.json() as { state?: string }
  expect(response.status, JSON.stringify(answer)).toBe(200)
  return answer.state ?? ''
}
const S = HOUR / 1000

let opened: { spaceId: string }
let unbooked: { spaceId: string }
let always: { spaceId: string }

beforeAll(async () => {
  await ready()
  const where = await place()
  const room = await bookable(where)
  // Tuesday 09:00 to 17:00 and Wednesday 18:00 to 22:00; London is on UTC in January.
  await rows('INSERT INTO spaces_opening_hours (bookable_id, weekday, opens_at, closes_at) VALUES (?, 2, \'09:00\', \'17:00\'), (?, 3, \'18:00\', \'22:00\')', room.id, room.id)
  const p = await purpose()
  expect(await ask(person(['spaces.booking.request']), { bookableId: room.id, purposeId: p, startsAt: at(10), endsAt: at(12), title: 'Read-through', notes: null, attendees: null })).toBe('confirmed')
  expect((await coreReq('POST', '/api/core/closures', { venueId: where.venueId, title: 'Rewiring', allDay: false, from: '2027-01-13T19:00', to: '2027-01-13T20:00', blocksPerformances: false })).status).toBe(200)
  opened = where
  unbooked = await place()
  always = await place()
  const open = await bookable(always)
  await rows('UPDATE spaces_bookables SET always_open = 1 WHERE id = ?', open.id)
})

describe('room use (REP-24)', () => {
  it('counts the hours open less closures, and the Confirmed hours booked, over the whole window', async () => {
    const use = await inContext(() => roomUse({ spaceIds: [opened.spaceId, unbooked.spaceId, always.spaceId], from: at(0), to: at(48) }))
    expect(use).toEqual([
      { spaceId: opened.spaceId, bucket: null, openSeconds: 11 * S, bookedSeconds: 2 * S },
      { spaceId: unbooked.spaceId, bucket: null, openSeconds: null, bookedSeconds: 0 },
      { spaceId: always.spaceId, bucket: null, openSeconds: 48 * S, bookedSeconds: 0 },
    ])
  })

  it('splits by operating day, which starts at 04:00, and by month', async () => {
    const window = { spaceIds: [opened.spaceId], from: at(0), to: at(48) }
    expect(await inContext(() => roomUse({ ...window, by: 'day' }))).toEqual([
      { spaceId: opened.spaceId, bucket: '2027-01-11', openSeconds: 0, bookedSeconds: 0 },
      { spaceId: opened.spaceId, bucket: '2027-01-12', openSeconds: 8 * S, bookedSeconds: 2 * S },
      { spaceId: opened.spaceId, bucket: '2027-01-13', openSeconds: 3 * S, bookedSeconds: 0 },
    ])
    expect(await inContext(() => roomUse({ ...window, by: 'month' }))).toEqual([
      { spaceId: opened.spaceId, bucket: '2027-01', openSeconds: 11 * S, bookedSeconds: 2 * S },
    ])
  })

  it('clips a booking to the window', async () => {
    expect(await inContext(() => roomUse({ spaceIds: [opened.spaceId], from: at(11), to: at(13) }))).toEqual([
      { spaceId: opened.spaceId, bucket: null, openSeconds: 2 * S, bookedSeconds: 1 * S },
    ])
  })

  it('refuses a window that ends before it starts, and more than 30 spaces', async () => {
    const refused = async (query: Parameters<typeof roomUse>[0]) => inContext(() => roomUse(query)).then(() => 'ok', (e: unknown) => isRefusal(e) ? (e as { code: string }).code : 'thrown')
    expect(await refused({ spaceIds: [opened.spaceId], from: at(5), to: at(5) })).toBe('spaces.room-use.window')
    expect(await refused({ spaceIds: Array.from({ length: 31 }, (_, i) => `spc_${i}`), from: at(0), to: at(1) })).toBe('spaces.room-use.too-many-spaces')
  })
})
