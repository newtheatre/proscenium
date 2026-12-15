// Find a time (AV-11 to AV-13): who is in a find, the grid's levels, best times with must-have people,
// commitments elsewhere, Availability's own stated busy time, and rooms taken (T-AV-15 to T-AV-18).
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { crews } from '../../../../tests/fixtures/modules/crews/server/contributions/availability.group/crews'
import { crew } from '../../../../tests/fixtures/modules/crewcall/server/contributions/core.person-busy/crewcall'
import { personsBusy } from '../../../person-busy/server/services'
import createVenue from '../../../core/server/api/core/venues/index.post'
import findPost from '../../server/api/availability/find/index.post'
import options from '../../server/api/availability/find/options.get'
import findPeople from '../../server/api/availability/find/people.get'
import newException from '../../server/api/availability/exceptions/index.post'
import mine from '../../server/api/availability/me.get'
import { declaredEntries, mayOpen } from '../../../core/server/interface/navigation'

const app = server({
  'POST /api/core/venues': createVenue,
  'POST /api/availability/find': findPost,
  'GET /api/availability/find/options': options,
  'GET /api/availability/find/people': findPeople,
  'POST /api/availability/exceptions': newException,
  'GET /api/availability/me': mine,
})

const NOV_24 = Date.UTC(2026, 10, 24, 9)
const TUESDAY = '2027-01-12'

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function run(write: (unit: UnitView) => unknown | Promise<unknown>) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}

async function account(name: string): Promise<Actor> {
  const who = person([])
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', who.accountId, name, NOV_24, NOV_24)
  return who
}

const mark = (who: Actor, from: string, until: string, level: string) => req(who, 'POST', '/api/availability/exceptions', { firstDate: TUESDAY, lastDate: TUESDAY, weekdays: null, from, until, level, reason: null, reasonShared: false })
const ask = (fields: Record<string, unknown>) => ({ groupIds: [], accountIds: [], must: [], from: TUESDAY, to: TUESDAY, hoursFrom: '17:00', hoursTo: '22:00', length: 60, spaceIds: [], roomOptional: false, ...fields })

let ana: Actor, ben: Actor, cat: Actor, planner: Actor

beforeAll(async () => {
  setClock(NOV_24)
  resetRateLimits()
  await setModule('availability', true)
  await setModule('occupancy', true)
  await setModule('crews', true)
  await setModule('crewcall', true)
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  ;[ana, ben, cat] = [await account('Ana'), await account('Ben'), await account('Cat')]
  planner = await account('Pat')
  planner.grants = [{ ability: 'availability.find.use', via: 'role' }] as Actor['grants']
  crews.set('crews:find', { label: 'Find crew', members: [ana.accountId!, ben.accountId!, cat.accountId!], planners: [planner.accountId!] })
  expect((await mark(ana, '17:00', '22:00', 'free')).status).toBe(200)
  expect((await mark(ana, '18:00', '20:00', 'busy')).status).toBe(200)
  expect((await mark(ben, '19:00', '20:00', 'maybe')).status).toBe(200)
})

describe('who is in a find (F1, T-AV-15)', () => {
  it('holds the group\'s people for its planner, refuses a group they do not plan for, and offers their groups', async () => {
    const found = await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'] }))
    expect(found.status, JSON.stringify(found.body)).toBe(200)
    expect(found.body.people.map((p: { name: string }) => p.name)).toEqual(['Ana', 'Ben', 'Cat'])
    expect((await req(person(['availability.find.use']), 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'] }))).status).toBe(403)
    expect((await req(planner, 'GET', '/api/availability/find/options')).body.groups).toContainEqual({ id: 'crews:find', label: 'Find crew' })
  })
})

describe('one way in to asking people (Matt\'s ruling, 6 December 2026)', () => {
  it('lists Find a time for whoever may find or send requests, and tells the screen which of the two they may do', async () => {
    const sender = person(['availability.request.send'])
    const both = person(['availability.find.use', 'availability.request.send'])
    const entries = await inContext(() => declaredEntries())
    const find = entries.find(e => e.id === 'availability.find')!
    expect(entries.find(e => e.id === 'availability.requests')).toMatchObject({ unlisted: true, ability: 'availability.request.send' })
    for (const who of [sender, planner, both]) expect((await inContext(() => mayOpen(who, find), who)).allowed).toBe(true)
    expect((await inContext(() => mayOpen(person([]), find))).allowed).toBe(false)
    expect((await req(planner, 'GET', '/api/availability/find/options')).body.requests).toBe(false)
    expect((await req(both, 'GET', '/api/availability/find/options')).body.requests).toBe(true)
    // Someone who may only send requests is refused Find a time's options, and the screen sends them to their requests.
    expect((await req(sender, 'GET', '/api/availability/find/options')).status).toBe(403)
  })
})

describe('named people (F1, AV-11)', () => {
  it('offers only people the organiser plans for, and finds with them alone', async () => {
    const word = `Quillon${crypto.randomUUID().slice(0, 6)}`
    const inCrew = await account(`Dee ${word}`)
    const outside = await account(`Eve ${word}`)
    crews.set('crews:named', { label: 'Named crew', members: [inCrew.accountId!], planners: [planner.accountId!] })
    const offered = await req(planner, 'GET', `/api/availability/find/people?q=${word}`)
    expect(offered.status, JSON.stringify(offered.body)).toBe(200)
    expect(offered.body.people.map((p: { id: string }) => p.id)).toEqual([inCrew.accountId])
    expect((await req(person([]), 'GET', `/api/availability/find/people?q=${word}`)).status).toBe(403)

    const found = await req(planner, 'POST', '/api/availability/find', ask({ accountIds: [inCrew.accountId, outside.accountId] }))
    expect(found.status, JSON.stringify(found.body)).toBe(200)
    expect(found.body.people.map((p: { id: string }) => p.id)).toEqual([inCrew.accountId])
    expect(found.body.hidden).toBe(1)
  })
})

describe('the grid and best times (F2, F3, T-AV-16, T-AV-17)', () => {
  it('gives each person\'s day, and ranks slots where every must-have person is free', async () => {
    const found = await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'], must: [ana.accountId] }))
    const anaDay = found.body.weeks[ana.accountId!][TUESDAY]
    expect(anaDay).toContainEqual({ start: 1080, end: 1200, level: 'busy' })
    expect(found.body.best[0]).toMatchObject({ date: TUESDAY, start: 1020, end: 1080, free: 1, maybe: 0, unknown: 2 })
    expect(found.body.best.every((s: { start: number, end: number }) => s.end <= 1080 || s.start >= 1200)).toBe(true)
    const loose = await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'] }))
    expect(loose.body.best.length).toBe(9)
    expect(loose.body.best.at(-1)).toMatchObject({ start: 1170, busy: 1, maybe: 1 })
  })

  it('refuses a window over 62 days, hours off the step and a length that does not fit', async () => {
    expect((await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'], to: '2027-03-31' }))).body.code).toBe('availability.window')
    expect((await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'], hoursFrom: '17:10' }))).body.code).toBe('availability.hours')
    expect((await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'], length: 600 }))).body.code).toBe('availability.length')
  })
})

describe('rooms (F5, T-AV-18)', () => {
  it('leaves out slots when a chosen room is taken, unless the room is optional', async () => {
    const admin = person(['core.venue.manage'])
    const made = await req(admin, 'POST', '/api/core/venues', { name: 'Find venue' })
    const space = made.body.spaceId as string
    await env.DB.prepare('INSERT INTO core_closures (id, venue_id, space_id, kind, title, starts_at, ends_at, all_day, blocks_performances, source, created_at) VALUES (?, ?, ?, \'closure\', \'Get-out\', ?, ?, 0, 1, \'manual\', 0)')
      .bind(newId('clo'), made.body.venueId, space, Date.UTC(2027, 0, 12, 17), Date.UTC(2027, 0, 12, 18)).run()
    const found = await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'], must: [ana.accountId], spaceIds: [space] }))
    expect(found.body.taken[TUESDAY]).toEqual([expect.objectContaining({ start: 1020, end: 1080 })])
    expect(found.body.best.some((s: { start: number }) => s.start === 1020)).toBe(false)
    const optional = await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'], must: [ana.accountId], spaceIds: [space], roomOptional: true }))
    expect(optional.body.best[0].start).toBe(1020)
  })
})

describe('commitments elsewhere (F4, AV-07)', () => {
  it('counts a firm commitment as busy and a pencil as maybe, naming its kind, and never doubles our own', async () => {
    crew.calls = [
      { accountId: ben.accountId!, kind: 'call', from: Date.UTC(2027, 0, 12, 17), to: Date.UTC(2027, 0, 12, 18), firm: true, labelKey: 'crewcall.call', record: null },
      { accountId: cat.accountId!, kind: 'pencil', from: Date.UTC(2027, 0, 12, 20), to: Date.UTC(2027, 0, 12, 21), firm: false, labelKey: 'crewcall.pencil', record: null },
    ]
    const found = await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'] }))
    expect(found.body.weeks[ben.accountId!][TUESDAY]).toContainEqual({ start: 1020, end: 1080, level: 'busy', commitment: 'crewcall.call' })
    expect(found.body.weeks[cat.accountId!][TUESDAY]).toContainEqual({ start: 1200, end: 1260, level: 'maybe', commitment: 'crewcall.pencil' })
    expect(found.body.weeks[ana.accountId!][TUESDAY]).toContainEqual({ start: 1080, end: 1200, level: 'busy' })
    const withBen = await req(planner, 'POST', '/api/availability/find', ask({ groupIds: ['crews:find'], must: [ben.accountId] }))
    expect(withBen.body.best.some((s: { start: number }) => s.start === 1020)).toBe(false)
    expect((await req(ben, 'GET', `/api/availability/me?from=${TUESDAY}&to=${TUESDAY}`)).body.commitments).toEqual({ [TUESDAY]: [{ start: 1020, end: 1080, labelKey: 'crewcall.call', firm: true }] })
    expect((await req(ana, 'GET', `/api/availability/me?from=${TUESDAY}&to=${TUESDAY}`)).body.commitments).toEqual({})
    crew.calls = []
  })

  it('reports stated busy time, and nothing maybe, as not firm and without a reason', async () => {
    const rows = await inContext(() => personsBusy([ana.accountId!, ben.accountId!], Date.UTC(2027, 0, 12), Date.UTC(2027, 0, 13)))
    expect(rows.filter(r => r.source === 'availability')).toEqual([
      { accountId: ana.accountId, kind: 'unavailable', from: Date.UTC(2027, 0, 12, 18), to: Date.UTC(2027, 0, 12, 20), firm: false, labelKey: 'availability.unavailable', record: null, source: 'availability' },
    ])
  })
})
