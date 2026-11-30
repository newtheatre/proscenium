// REP-24: Spaces' room figures for Reports, from roomUse: time open less closures, time booked and room
// use, by space, venue, operating day, month or committee year, for holders of spaces.report.view.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, type Actor, type MeasureQuery } from '#kit'
import { readMeasure } from '#modules/core'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import book from '../../server/api/spaces/bookings/index.post'
import { at, bookable, coreReq, place, purpose, ready } from './stage'

const reader = person(['spaces.report.view'])
const PERIOD = { from: '2027-01-12', to: '2027-01-13' }
let opened: { venueId: string, spaceId: string }
let always: { venueId: string, spaceId: string }
let unbooked: { venueId: string, spaceId: string }

const read = (id: string, query: Partial<MeasureQuery> = {}, actor: Actor = reader) =>
  inContext(() => readMeasure(`spaces.${id}`, { ...PERIOD, by: [], filter: { key: 'space', values: [opened.spaceId, always.spaceId, unbooked.spaceId] }, ...query } as MeasureQuery, actor), actor)

beforeAll(async () => {
  await ready()
  opened = await place()
  const room = await bookable(opened)
  // Tuesday 09:00 to 17:00 and Wednesday 18:00 to 22:00, with an hour closed on the Wednesday.
  await rows('INSERT INTO spaces_opening_hours (bookable_id, weekday, opens_at, closes_at) VALUES (?, 2, \'09:00\', \'17:00\'), (?, 3, \'18:00\', \'22:00\')', room.id, room.id)
  const app = server({ 'POST /api/spaces/bookings': book })
  const made = await call(app, 'POST', '/api/spaces/bookings', { actor: person(['spaces.booking.request']), body: { bookableId: room.id, purposeId: await purpose(), startsAt: at(10), endsAt: at(12), title: 'Read-through', notes: null, attendees: null }, headers: { 'idempotency-key': newId('req') } })
  expect(made.status).toBe(200)
  expect((await coreReq('POST', '/api/core/closures', { venueId: opened.venueId, title: 'Rewiring', allDay: false, from: '2027-01-13T19:00', to: '2027-01-13T20:00', blocksPerformances: false })).status).toBe(200)
  always = await place()
  await rows('UPDATE spaces_bookables SET always_open = 1 WHERE id = ?', (await bookable(always)).id)
  unbooked = await place()
})

describe('room figures (REP-24)', () => {
  it('counts minutes open less closures and minutes booked, leaving out a space with no room', async () => {
    expect(await read('time-open', { by: ['space'] })).toEqual({ state: 'ok', rows: expect.arrayContaining([{ keys: { space: opened.spaceId }, value: 660 }, { keys: { space: always.spaceId }, value: 2880 }]) })
    expect(await read('time-booked')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 120 }] })
    expect(await read('time-booked', { by: ['venue'], filter: { key: 'venue', values: [opened.venueId] } })).toEqual({ state: 'ok', rows: [{ keys: { venue: opened.venueId }, value: 120 }] })
  })

  it('breaks down by operating day and by committee year, and works out room use', async () => {
    expect(await read('time-open', { by: ['day'], filter: { key: 'space', values: [opened.spaceId] } })).toEqual({ state: 'ok', rows: [{ keys: { day: '2027-01-12' }, value: 480 }, { keys: { day: '2027-01-13' }, value: 180 }] })
    expect(await read('room-use', { by: ['space'], filter: { key: 'space', values: [opened.spaceId] } })).toMatchObject({ state: 'ok', rows: [{ keys: { space: opened.spaceId }, value: expect.closeTo(120 / 660 * 100, 0) }] })
    expect(await read('time-booked', { by: ['committee-year'] })).toEqual({ state: 'unsupported' })
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'core.organisation.year-end', '07-31', { reason: 'test', confirm: true })
      await unit.commit()
    })
    expect(await read('time-booked', { by: ['committee-year'] })).toEqual({ state: 'ok', rows: [{ keys: { 'committee-year': '2026-08-01' }, value: 120 }] })
  })

  it('answers nothing for a production scope, and needs spaces.report.view', async () => {
    expect(await read('time-open', { scope: { production: 'prd_none' }, filter: undefined })).toEqual({ state: 'unsupported' })
    expect(await read('time-open', {}, person([])).catch((e: { code: string }) => e.code)).toBe('core.access.denied')
  })
})
