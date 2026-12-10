// A person's own calls and the sweep (I-14, I-16; rules V1, V4, A1, A2, N4, part 3's sweep): a cast
// member with no grant sees and answers only their own calls, and the sweep finishes, expires, reminds and forgets.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock } from '#kit'
import { call, inContext, person, rows, server, testAccess } from '../../../../tests/integration/helpers'
import myCalls from '../../server/api/rehearsals/me/calls/index.get'
import respond from '../../server/api/rehearsals/me/calls/[id]/response.post'
import others from '../../server/api/rehearsals/me/calls/[id]/others.get'
import feed from '../../server/contributions/core.calendar-feed/calls'
import thisWeek from '../../server/contributions/core.count/this-week'
import { sweep } from '../../server/sweep'
import { DAY, NOV_24, at, castMember, code, grantedManager, kind, manager, ok, positions, production, ready, req } from './stage'

const mine = server({ 'GET /api/rehearsals/me/calls': myCalls, 'POST /api/rehearsals/me/calls/:id/response': respond, 'GET /api/rehearsals/me/calls/:id/others': others })
const sm = manager()
const as = (accountId: string) => person([], { accountId })
async function me<T = any>(accountId: string, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(mine, method, path, { actor: as(accountId), body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const callBody = (productionId: string, kindTermId: string, day: number, extra: Record<string, unknown> = {}) => ({
  productionId, kindTermId, title: `Day ${day}`, startsAt: at(day, 19), endsAt: at(day, 22), bookableId: null, place: 'The studio', notes: 'Bring a pencil', privateNotes: 'Watch the time', ...extra,
})
const named = (...accountIds: string[]) => accountIds.map(accountId => ({ accountId, fromAt: null, untilAt: null }))
const sweepNow = () => inContext(async () => {
  const unit = createUnit()
  const result = await sweep(unit.view())
  await unit.commit()
  return result
})
async function setting(key: string, value: unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key as never, value as never, { reason: 'test' })
    await unit.commit()
  })
}

let lead = ''
beforeAll(async () => {
  await ready()
  await positions()
  lead = await grantedManager()
})
afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

describe('my rehearsals (I-14; V1, A1)', () => {
  it('counts the published calls a person is called to in the next seven days, for the home card (M4)', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const [ann, ben] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben')]
    const kindId = await kind()
    for (const day of [1, 2, 9]) {
      const id = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, day), people: named(ann) })).callId
      ok(await req(sm, 'POST', `/api/rehearsals/calls/${id}/publish`, {}))
    }
    ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 3), people: named(ann) }))
    setClock(at(0, 9))
    expect(await inContext(() => thisWeek.value(as(ann)))).toBe(2)
    expect(await inContext(() => thisWeek.value(as(ben)))).toBe(0)
    setClock(at(1, 23))
    expect(await inContext(() => thisWeek.value(as(ann)))).toBe(1)
    setClock(NOV_24)
  })

  it('says whether a calendar has fetched the person\'s address, so the page can fold its panel to a link', async () => {
    const someone = newId('acc')
    expect((await me(someone, 'GET', '/api/rehearsals/me/calls')).body.feed).toBe(false)
    // The address row as Calendar feed writes it; making it here would need the site's origin, which only a request records.
    await rows('INSERT INTO calendar_feed_tokens (account_id, token_hash, generation, created_at) VALUES (?, ?, 1, ?)', someone, newId('hash'), NOV_24)
    expect((await me(someone, 'GET', '/api/rehearsals/me/calls')).body.feed).toBe(false)
    await rows('UPDATE calendar_feed_tokens SET fetched_at = ? WHERE account_id = ?', NOV_24, someone)
    expect((await me(someone, 'GET', '/api/rehearsals/me/calls')).body.feed).toBe(true)
  })

  it('shows a cast member with no grant only their own published calls, and takes their answer', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const [ann, ben] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben')]
    const kindId = await kind()
    const theirs = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 1), people: [{ accountId: ann, fromAt: at(1, 20), untilAt: null }, ...named(ben)] })).callId
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${theirs}/publish`, {}))
    ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 2), people: named(ann) }))

    const got = ok(await me(ann, 'GET', '/api/rehearsals/me/calls'))
    expect(got.calls).toHaveLength(1)
    expect(got.calls[0]).toMatchObject({ id: theirs, fromAt: at(1, 20), place: 'The studio', notes: 'Bring a pencil', response: 'none', changed: false })
    expect(got.calls[0]).not.toHaveProperty('privateNotes')
    expect(JSON.stringify(got)).not.toContain(ben)

    ok(await me(ann, 'POST', `/api/rehearsals/me/calls/${theirs}/response`, { response: 'seen' }))
    ok(await me(ben, 'POST', `/api/rehearsals/me/calls/${theirs}/response`, { response: 'cannot', note: 'Exam that evening' }))
    expect(await rows('SELECT account_id, type_key FROM core_notifications WHERE type_key = \'rehearsals.manager.cannot-come\' AND subject_id = ?', theirs)).toEqual([{ account_id: lead, type_key: 'rehearsals.manager.cannot-come' }])
    expect((await me(newId('acc'), 'POST', `/api/rehearsals/me/calls/${theirs}/response`, { response: 'seen' })).status).toBe(404)
    expect(ok(await me(ann, 'GET', '/api/rehearsals/me/calls')).calls[0].response).toBe('seen')
  })
})

describe('who else is called (M2; V2)', () => {
  it('names the others on a call, at their own times, only to someone called and only while the team sees the whole schedule', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const [ann, ben, cat] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben'), await castMember(productionId, 'Cat')]
    const kindId = await kind()
    const id = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 25), people: [...named(ann), { accountId: ben, fromAt: at(25, 20), untilAt: at(25, 21) }, ...named(cat)] })).callId
    expect((await me(ann, 'GET', `/api/rehearsals/me/calls/${id}/others`)).status).toBe(404)
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${id}/publish`, {}))

    expect(ok(await me(ann, 'GET', `/api/rehearsals/me/calls/${id}/others`)).others).toEqual([
      { name: 'Cat', fromAt: null, untilAt: null },
      { name: 'Ben', fromAt: at(25, 20), untilAt: at(25, 21) },
    ])
    expect((await me(newId('acc'), 'GET', `/api/rehearsals/me/calls/${id}/others`)).status).toBe(404)
    await setting('rehearsals.schedule.team-sees', 'own')
    expect(ok(await me(ann, 'GET', `/api/rehearsals/me/calls/${id}/others`)).others).toBeNull()
    await setting('rehearsals.schedule.team-sees', 'full')
  })
})

describe('the calendar feed (I-16; V4)', () => {
  it('lists only that person\'s published calls at their own times, and marks a cancelled one', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const ann = await castMember(productionId, 'Ann')
    const kindId = await kind()
    const kept = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 3), people: [{ accountId: ann, fromAt: at(3, 20), untilAt: at(3, 21) }] })).callId
    const dropped = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 4), people: named(ann) })).callId
    ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 5), people: named(ann) }))
    for (const id of [kept, dropped]) ok(await req(sm, 'POST', `/api/rehearsals/calls/${id}/publish`, {}))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${dropped}/cancel`, { note: 'Venue closed.' }))
    const events = await inContext(() => feed.events(ann, at(0, 0), at(10, 0)))
    expect(events.map(e => [e.key, e.startsAt, e.endsAt, e.status])).toEqual([[kept, at(3, 20), at(3, 21), 'confirmed'], [dropped, at(4, 19), at(4, 22), 'cancelled']])
    expect(events[0]!.title).toMatch(/^Rehearsing \d+: /)
    expect(events[0]!.location).toBe('The studio')
  })
})

describe('the sweep (part 3; N4, A2)', () => {
  it('finishes past calls, deletes long-past drafts, and reminds and nudges each person once', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const [ann, ben, cal] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben'), await castMember(productionId, 'Cal')]
    const kindId = await kind()
    const soon = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 6), people: [{ accountId: ann, fromAt: at(6, 20), untilAt: null }, ...named(ben, cal)] })).callId
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${soon}/publish`, {}))
    const stale = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 6), people: named(ann) })).callId
    await setting('rehearsals.calls.ask-to-confirm', true)
    ok(await me(ann, 'POST', `/api/rehearsals/me/calls/${soon}/response`, { response: 'seen' }))
    // Someone who said they cannot come is neither reminded nor nudged (R10, ruled 2 December 2026).
    ok(await me(cal, 'POST', `/api/rehearsals/me/calls/${soon}/response`, { response: 'cannot', note: 'Away' }))

    setClock(at(6, 17))
    expect(await sweepNow()).toMatchObject({ reminded: 2, nudged: 1 })
    expect(await sweepNow()).toMatchObject({ reminded: 2, nudged: 1 })
    expect(await rows('SELECT account_id, count(*) AS n FROM core_notifications WHERE type_key = \'rehearsals.call.reminder\' AND subject_id = ? GROUP BY account_id ORDER BY account_id', soon))
      .toEqual([ann, ben].sort().map(account_id => ({ account_id, n: 1 })))
    expect(await rows('SELECT account_id FROM core_notifications WHERE type_key = \'rehearsals.call.confirm-nudge\' AND subject_id = ?', soon)).toEqual([{ account_id: ben }])

    setClock(at(6, 22) + 8 * DAY)
    await sweepNow()
    expect(await rows('SELECT state FROM rehearsals_calls WHERE id = ?', soon)).toEqual([{ state: 'done' }])
    expect(await rows('SELECT 1 FROM rehearsals_calls WHERE id = ?', stale)).toEqual([])
    expect(code(await me(ann, 'POST', `/api/rehearsals/me/calls/${soon}/response`, { response: 'seen' }))).toBe('rehearsals.closed')
    await setting('rehearsals.calls.ask-to-confirm', false)
    setClock(NOV_24)
  })

  it('reminds and nudges thirty people on thirty calls in the one sweep, within the unit\'s statement limit', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const people: string[] = []
    for (let i = 0; i < 30; i++) {
      const who = await castMember(productionId, `Crew ${i}`)
      people.push(who)
      const callId = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 8), title: `Scene ${i}`, people: named(who) })).callId
      ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    }
    await setting('rehearsals.calls.ask-to-confirm', true)
    setClock(at(8, 17))
    expect(await sweepNow()).toMatchObject({ reminded: 30, nudged: 30 })
    const told = (type: string) => rows('SELECT DISTINCT account_id FROM core_notifications WHERE type_key = ? AND account_id IN (SELECT value FROM json_each(?))', type, JSON.stringify(people))
    expect(await told('rehearsals.call.reminder')).toHaveLength(30)
    expect(await told('rehearsals.call.confirm-nudge')).toHaveLength(30)
    await setting('rehearsals.calls.ask-to-confirm', false)
    setClock(NOV_24)
  })

  it('forgets who was called once rehearsals.attendance.keep-for has passed since the call ended, keeping the call', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const ann = await castMember(productionId, 'Ann')
    const kindId = await kind()
    const old = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 1), people: named(ann) })).callId
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${old}/publish`, {}))
    const called = () => rows('SELECT account_id FROM rehearsals_call_people WHERE call_id = ?', old)

    setClock(at(1, 22) + 700 * DAY)
    await sweepNow()
    expect(await called()).toEqual([{ account_id: ann }])
    setClock(at(1, 22) + 740 * DAY)
    expect((await sweepNow()).forgotten).toBeGreaterThan(0)
    expect(await called()).toEqual([])
    expect(await rows('SELECT state FROM rehearsals_calls WHERE id = ?', old)).toEqual([{ state: 'done' }])
    expect(await sweepNow()).toMatchObject({ forgotten: 0 })
    setClock(NOV_24)
  })
})
