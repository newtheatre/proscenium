// Series (SP-20, SP-21, SP-29; rules R1 to R8, A7) and proof P-6: every occurrence checked and listed,
// clashes left out by choice, the whole series saved or nothing, the wall-clock time kept across a
// clock change, changing or cancelling later or all, and a series decided at once.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock, type Actor } from '#kit'
import { call, deliver, inContext, person, rows, server, testAccess } from '../../../../tests/integration/helpers'
import { sweepBookings } from '../../server/changes'
import book from '../../server/api/spaces/bookings/index.post'
import checkSeries from '../../server/api/spaces/series/check.post'
import makeSeries from '../../server/api/spaces/series/index.post'
import cancelSeries from '../../server/api/spaces/series/[id]/cancel.post'
import changeSeries from '../../server/api/spaces/series/[id]/change/index.post'
import checkChange from '../../server/api/spaces/series/[id]/change/check.post'
import confirmSeries from '../../server/api/spaces/series/[id]/confirm.post'
import declineSeries from '../../server/api/spaces/series/[id]/decline.post'
import waiting from '../../server/contributions/core.count/requests-waiting'
import { NOV_24, bookable, place, purpose, ready, realDecider, withRealDeciders } from './stage'

const app = server({
  'POST /api/spaces/bookings': book,
  'POST /api/spaces/series/check': checkSeries,
  'POST /api/spaces/series': makeSeries,
  'POST /api/spaces/series/:id/cancel': cancelSeries,
  'POST /api/spaces/series/:id/change/check': checkChange,
  'POST /api/spaces/series/:id/change': changeSeries,
  'POST /api/spaces/series/:id/confirm': confirmSeries,
  'POST /api/spaces/series/:id/decline': declineSeries,
})

const member = () => person(['spaces.booking.request'])
const decider = () => person(['spaces.booking.decide'])
const MARCH_1 = Date.UTC(2027, 2, 1, 9)

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const code = (r: { body: any }) => r.body?.code ?? r.body?.data?.code

async function room() {
  const b = await bookable(await place())
  await rows('UPDATE spaces_bookables SET always_open = 1 WHERE id = ?', b.id)
  return b
}
const weekly = (bookableId: string, purposeId: string, first: string, last: string, more: Record<string, unknown> = {}) => ({
  bookableId, purposeId, frequency: 'weekly', weekdays: null, startsLocal: '19:00', lengthMinutes: 120, firstDate: first, lastDate: last,
  title: 'Hamlet rehearsals', notes: null, attendees: null, leaveOut: [], ...more,
})
const times = (seriesId: string) => rows<{ state: string, starts_at: number, ends_at: number }>('SELECT state, starts_at, ends_at FROM spaces_bookings WHERE series_id = ? ORDER BY starts_at, state', seriesId)
  .then(r => r.map(x => `${x.state} ${new Date(x.starts_at).toISOString().slice(0, 16)} ${(x.ends_at - x.starts_at) / 60_000}`))
const states = (seriesId: string) => rows<{ state: string }>('SELECT state FROM spaces_bookings WHERE series_id = ? ORDER BY starts_at', seriesId).then(r => r.map(x => x.state))

beforeAll(async () => {
  await ready()
  withRealDeciders()
})
afterAll(() => setAccessProvider(testAccess))

describe('making a series (R1, R2, R4, R5)', () => {
  it('lists every occurrence with its own outcome, and books the rest once a clash is left out', async () => {
    const r = await room()
    const p = await purpose()
    await req(member(), 'POST', '/api/spaces/bookings', { bookableId: r.id, purposeId: p, startsAt: Date.UTC(2027, 0, 12, 19), endsAt: Date.UTC(2027, 0, 12, 20), title: 'Someone else', notes: null, attendees: null })
    const ask = weekly(r.id, p, '2026-12-29', '2027-01-19')
    const checked = (await req(member(), 'POST', '/api/spaces/series/check', ask)).body
    expect(checked.occurrences.map((o: any) => [o.date, o.outcome])).toEqual([['2026-12-29', 'confirm'], ['2027-01-05', 'confirm'], ['2027-01-12', 'refused'], ['2027-01-19', 'confirm']])
    expect(checked.occurrences[2].rule).toBe('C1')

    expect(code(await req(member(), 'POST', '/api/spaces/series', ask))).toBe('spaces.series.clashes')
    const made = await req(member(), 'POST', '/api/spaces/series', { ...ask, leaveOut: ['2027-01-12'] })
    expect(made.body, JSON.stringify(made.body)).toMatchObject({ state: 'confirmed', occurrences: 3 })
    expect(await states(made.body.seriesId)).toEqual(['confirmed', 'confirmed', 'confirmed'])
  })

  it('refuses more occurrences than the limit, and a purpose that may not repeat', async () => {
    const r = await room()
    const p = await purpose()
    await rows('UPDATE spaces_purposes SET may_repeat = 0 WHERE id = ?', p)
    expect(code(await req(member(), 'POST', '/api/spaces/series/check', weekly(r.id, p, '2027-01-05', '2027-01-12')))).toBe('spaces.series.no-repeat')
    const q = await purpose()
    expect(code(await req(member(), 'POST', '/api/spaces/series/check', { ...weekly(r.id, q, '2027-01-05', '2027-01-12'), frequency: 'daily', lastDate: '2027-03-05' }))).toBe('spaces.series.too-many')
  })

  it('P-6: of two overlapping series saved at once, one is saved whole and the other not at all', async () => {
    const r = await room()
    const p = await purpose()
    const results = await Promise.all([
      req(member(), 'POST', '/api/spaces/series', weekly(r.id, p, '2027-01-04', '2027-01-18')),
      req(member(), 'POST', '/api/spaces/series', { ...weekly(r.id, p, '2027-01-04', '2027-01-18'), startsLocal: '20:00' }),
    ])
    expect(results.map(x => x.status).sort()).toEqual([200, 409])
    const counts = await rows<{ series_id: string, n: number }>('SELECT series_id, count(*) AS n FROM spaces_bookings WHERE bookable_id = ? GROUP BY series_id', r.id)
    expect(counts).toHaveLength(1)
    expect(counts[0]!.n).toBe(3)
  })
})

describe('the clock (R3)', () => {
  it('keeps 19:00 as 19:00 across the clock change, and refuses a time the clocks skip', async () => {
    setClock(MARCH_1)
    const r = await room()
    const p = await purpose()
    const made = await req(member(), 'POST', '/api/spaces/series', weekly(r.id, p, '2027-03-23', '2027-03-30'))
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const times = await rows<{ starts_at: number }>('SELECT starts_at FROM spaces_bookings WHERE series_id = ? ORDER BY starts_at', made.body.seriesId)
    expect(times.map(t => t.starts_at)).toEqual([Date.UTC(2027, 2, 23, 19), Date.UTC(2027, 2, 30, 18)])

    const night = (await req(member(), 'POST', '/api/spaces/series/check', { ...weekly(r.id, p, '2027-03-27', '2027-03-29'), frequency: 'daily', startsLocal: '01:30', lengthMinutes: 30 })).body
    expect(night.occurrences.map((o: any) => o.code ?? o.outcome)).toEqual(['confirm', 'spaces.series.no-such-time', 'confirm'])
    setClock(NOV_24)
  })
})

describe('changing a series (R6, R7)', () => {
  it('cancels this and later ones, then all that are left, and ends the series', async () => {
    const r = await room()
    const p = await purpose()
    const who = member()
    const made = (await req(who, 'POST', '/api/spaces/series', weekly(r.id, p, '2026-12-29', '2027-01-19'))).body
    const [, second] = await rows<{ id: string }>('SELECT id FROM spaces_bookings WHERE series_id = ? ORDER BY starts_at', made.seriesId)
    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/cancel`, { from: second!.id })).body).toMatchObject({ cancelled: 3 })
    expect(await states(made.seriesId)).toEqual(['confirmed', 'cancelled', 'cancelled', 'cancelled'])
    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/cancel`, {})).body).toMatchObject({ cancelled: 1 })
    expect(await rows('SELECT state FROM spaces_booking_series WHERE id = ?', made.seriesId)).toEqual([{ state: 'ended' }])
    expect(code(await req(member(), 'POST', `/api/spaces/series/${made.seriesId}/cancel`, {}))).toBe('core.access.denied')
  })

  it('makes staff say why they cancel someone else\'s series, and sends the booker their note (X5)', async () => {
    const r = await room()
    const p = await purpose()
    const who = member()
    const staff = person(['spaces.booking.manage'])
    const made = (await req(who, 'POST', '/api/spaces/series', weekly(r.id, p, '2026-12-29', '2027-01-19'))).body
    const [, second] = await rows<{ id: string }>('SELECT id FROM spaces_bookings WHERE series_id = ? ORDER BY starts_at', made.seriesId)
    expect(code(await req(staff, 'POST', `/api/spaces/series/${made.seriesId}/cancel`, { from: second!.id }))).toBe('spaces.booking.note-needed')
    expect(await states(made.seriesId)).toEqual(['confirmed', 'confirmed', 'confirmed', 'confirmed'])
    expect((await req(staff, 'POST', `/api/spaces/series/${made.seriesId}/cancel`, { from: second!.id, note: 'The room is being repainted' })).body).toMatchObject({ cancelled: 3 })
    const told = await rows<{ account_id: string, payload: string }>('SELECT account_id, payload FROM core_notifications WHERE type_key = \'spaces.booking-cancelled\' AND account_id = ?', who.accountId)
    expect(told).toHaveLength(1)
    expect(JSON.parse(told[0]!.payload)).toMatchObject({ note: 'The room is being repainted', title: 'Hamlet rehearsals', date: expect.stringContaining('5 January') })
    // The booker cancelling their own dates needs no note and is not sent one.
    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/cancel`, {})).body).toMatchObject({ cancelled: 1 })
    expect(await rows('SELECT 1 FROM core_notifications WHERE type_key = \'spaces.booking-cancelled\' AND account_id = ?', who.accountId)).toHaveLength(1)
  })

  it('moves this and later dates to another time, then all that are left, each keeping its own day', async () => {
    const r = await room()
    const p = await purpose()
    const who = member()
    const made = (await req(who, 'POST', '/api/spaces/series', weekly(r.id, p, '2026-12-29', '2027-01-19'))).body
    const [, second] = await rows<{ id: string }>('SELECT id FROM spaces_bookings WHERE series_id = ? ORDER BY starts_at', made.seriesId)
    const ask = { from: second!.id, bookableId: r.id, startsLocal: '20:00', lengthMinutes: 90, leaveOut: [] }
    const checked = await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change/check`, ask)
    expect(checked.body.occurrences.map((o: any) => [o.date, o.outcome]), JSON.stringify(checked.body)).toEqual([['2027-01-05', 'confirm'], ['2027-01-12', 'confirm'], ['2027-01-19', 'confirm']])
    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, ask)).body).toMatchObject({ changed: 3, requested: 0 })
    expect(await times(made.seriesId)).toEqual(['confirmed 2026-12-29T19:00 120', 'confirmed 2027-01-05T20:00 90', 'confirmed 2027-01-12T20:00 90', 'confirmed 2027-01-19T20:00 90'])
    expect(await rows('SELECT starts_local, length_minutes FROM spaces_booking_series WHERE id = ?', made.seriesId)).toEqual([{ starts_local: '19:00', length_minutes: 120 }])

    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, { ...ask, from: null, startsLocal: '18:00', lengthMinutes: 60 })).body).toMatchObject({ changed: 4 })
    expect((await times(made.seriesId)).map(t => t.slice(10))).toEqual(['2026-12-29T18:00 60', '2027-01-05T18:00 60', '2027-01-12T18:00 60', '2027-01-19T18:00 60'])
    expect(await rows('SELECT starts_local, length_minutes FROM spaces_booking_series WHERE id = ?', made.seriesId)).toEqual([{ starts_local: '18:00', length_minutes: 60 }])
    expect(await rows('SELECT count(*) AS n FROM spaces_booking_events WHERE booking_id = ? AND kind = \'changed\'', second!.id)).toEqual([{ n: 2 }])
    expect(code(await req(member(), 'POST', `/api/spaces/series/${made.seriesId}/change`, ask))).toBe('core.access.denied')
  })

  it('lists a date the new time clashes on, refuses the change until it is left out, and leaves that date as it was', async () => {
    const r = await room()
    const p = await purpose()
    const who = member()
    const made = (await req(who, 'POST', '/api/spaces/series', weekly(r.id, p, '2026-12-29', '2027-01-19'))).body
    await req(member(), 'POST', '/api/spaces/bookings', { bookableId: r.id, purposeId: p, startsAt: Date.UTC(2027, 0, 12, 21), endsAt: Date.UTC(2027, 0, 12, 22), title: 'Someone else', notes: null, attendees: null })
    const ask = { from: null, bookableId: r.id, startsLocal: '20:00', lengthMinutes: 120, leaveOut: [] as string[] }
    const checked = (await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change/check`, ask)).body
    expect(checked.occurrences.map((o: any) => o.rule ?? o.outcome)).toEqual(['confirm', 'confirm', 'C1', 'confirm'])
    expect(code(await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, ask))).toBe('spaces.series.clashes')
    expect((await times(made.seriesId)).every(t => t.includes('T19:00'))).toBe(true)
    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, { ...ask, leaveOut: ['2027-01-12'] })).body).toMatchObject({ changed: 3 })
    expect((await times(made.seriesId)).map(t => t.slice(10))).toEqual(['2026-12-29T20:00 120', '2027-01-05T20:00 120', '2027-01-12T19:00 120', '2027-01-19T20:00 120'])
    expect(await rows('SELECT starts_local FROM spaces_booking_series WHERE id = ?', made.seriesId)).toEqual([{ starts_local: '19:00' }])
  })

  it('asks again when the new time needs a decision: the dates keep their time until it is confirmed (X3)', async () => {
    const r = await room()
    const p = await purpose(5, { approval: 'approval' })
    const who = member()
    const made = (await req(who, 'POST', '/api/spaces/series', weekly(r.id, p, '2027-01-05', '2027-01-19'))).body
    await req(decider(), 'POST', `/api/spaces/series/${made.seriesId}/confirm`, {})
    const ask = { from: null, bookableId: r.id, startsLocal: '20:00', lengthMinutes: 120, leaveOut: [] }

    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, ask)).body).toMatchObject({ changed: 0, requested: 3 })
    expect((await times(made.seriesId)).map(t => t.slice(0, 26))).toEqual(['confirmed 2027-01-05T19:00', 'requested 2027-01-05T20:00', 'confirmed 2027-01-12T19:00', 'requested 2027-01-12T20:00', 'confirmed 2027-01-19T19:00', 'requested 2027-01-19T20:00'])
    expect(code(await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, ask))).toBe('spaces.booking.change-waiting')
    const approver = await realDecider()
    await deliver()
    const told = await rows<{ subject_id: string }>('SELECT n.subject_id FROM core_notifications n JOIN spaces_bookings b ON b.id = n.subject_id WHERE n.type_key = \'spaces.request-new\' AND n.account_id = ? AND b.series_id = ? AND b.replaces_id IS NOT NULL', approver, made.seriesId)
    expect(told.length, 'approvers are told of the change once').toBeGreaterThan(0)
    expect(new Set(told.map(t => t.subject_id)).size).toBe(1)
    expect((await req(decider(), 'POST', `/api/spaces/series/${made.seriesId}/decline`, { note: 'Not at eight.' })).body).toMatchObject({ declined: 3 })
    expect(await rows('SELECT state FROM spaces_booking_series WHERE id = ?', made.seriesId)).toEqual([{ state: 'active' }])

    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, ask)).body).toMatchObject({ requested: 3 })
    expect((await req(decider(), 'POST', `/api/spaces/series/${made.seriesId}/confirm`, {})).body).toMatchObject({ confirmed: 3 })
    const live = (await times(made.seriesId)).filter(t => !t.startsWith('declined'))
    expect(live.map(t => t.slice(0, 26))).toEqual(['cancelled 2027-01-05T19:00', 'confirmed 2027-01-05T20:00', 'cancelled 2027-01-12T19:00', 'confirmed 2027-01-12T20:00', 'cancelled 2027-01-19T19:00', 'confirmed 2027-01-19T20:00'])
  })

  it('moves a series still waiting for a decision in place, and refuses a date from another series', async () => {
    const r = await room()
    const p = await purpose(5, { approval: 'approval' })
    const who = member()
    const made = (await req(who, 'POST', '/api/spaces/series', weekly(r.id, p, '2027-01-05', '2027-01-12'))).body
    const ask = { from: null, bookableId: r.id, startsLocal: '10:00', lengthMinutes: 60, leaveOut: [] }
    expect((await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, ask)).body).toMatchObject({ changed: 2, requested: 0 })
    expect(await times(made.seriesId)).toEqual(['requested 2027-01-05T10:00 60', 'requested 2027-01-12T10:00 60'])
    const other = (await req(who, 'POST', '/api/spaces/series', { ...weekly(r.id, p, '2027-01-05', '2027-01-12'), startsLocal: '14:00' })).body
    const [stranger] = await rows<{ id: string }>('SELECT id FROM spaces_bookings WHERE series_id = ?', other.seriesId)
    expect(code(await req(who, 'POST', `/api/spaces/series/${made.seriesId}/change`, { ...ask, from: stranger!.id }))).toBe('spaces.series.not-in-series')
  })
})

describe('deciding a series (A7, SP-29)', () => {
  it('sends a whole series for a decision and confirms or declines it at once', async () => {
    const r = await room()
    const p = await purpose(5, { approval: 'approval' })
    const boss = decider()
    const count = () => inContext(() => waiting.value(boss), boss)
    const before = await count()
    const who = member()
    const a = (await req(who, 'POST', '/api/spaces/series', weekly(r.id, p, '2027-01-05', '2027-01-19'))).body
    expect(a.state).toBe('requested')
    // Three dates waiting are one request to decide.
    expect(await count()).toBe(before + 1)
    expect((await req(boss, 'POST', `/api/spaces/series/${a.seriesId}/confirm`, {})).body).toMatchObject({ confirmed: 3 })
    expect(await states(a.seriesId)).toEqual(['confirmed', 'confirmed', 'confirmed'])
    expect(await count()).toBe(before)
    // The booker's message opens the series' first date.
    const [opening] = await rows<{ id: string }>('SELECT id FROM spaces_bookings WHERE series_id = ? ORDER BY starts_at LIMIT 1', a.seriesId)
    expect(await rows('SELECT i.link FROM core_inbox_items i WHERE i.account_id = ? AND i.link LIKE \'/members/spaces/bookings/%\'', who.accountId)).toEqual([{ link: `/members/spaces/bookings/${opening!.id}` }])
    const b = (await req(member(), 'POST', '/api/spaces/series', { ...weekly(r.id, p, '2027-01-05', '2027-01-19'), startsLocal: '10:00' })).body
    expect(code(await req(decider(), 'POST', `/api/spaces/series/${b.seriesId}/decline`, {}))).toBe('spaces.booking.note-needed')
    expect((await req(decider(), 'POST', `/api/spaces/series/${b.seriesId}/decline`, { note: 'Not this term.' })).body).toMatchObject({ declined: 3 })
    expect(await states(b.seriesId)).toEqual(['declined', 'declined', 'declined'])
  })
})

describe('the sweep ends a spent series (part 3, the sweep; I-22)', () => {
  it('ends a series once no date is left to come, and leaves one with dates ahead', async () => {
    const r = await room()
    const p = await purpose()
    const who = member()
    setClock(NOV_24)
    const spent = (await req(who, 'POST', '/api/spaces/series', weekly(r.id, p, '2027-01-04', '2027-01-11'))).body.seriesId
    const going = (await req(member(), 'POST', '/api/spaces/series', weekly((await room()).id, p, '2027-01-05', '2027-01-19'))).body.seriesId
    const sweep = () => inContext(async () => {
      const unit = createUnit()
      const done = await sweepBookings(unit.view(), 500)
      await unit.commit()
      return done
    })
    setClock(Date.UTC(2027, 0, 13, 9))
    expect((await sweep()).ended).toBeGreaterThanOrEqual(1)
    expect((await sweep()).ended).toBe(0)
    setClock(NOV_24)
    expect(await rows('SELECT id, state FROM spaces_booking_series WHERE id IN (?, ?) ORDER BY first_date', spent, going)).toEqual([{ id: spent, state: 'ended' }, { id: going, state: 'active' }])
  })
})
