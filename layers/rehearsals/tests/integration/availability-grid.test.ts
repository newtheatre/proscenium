// P4 (RH-24, RH-20; rules F1 and F2): the team down, the rehearsal period across, each day shaded by
// Availability's level over the usual call time; asking the team for their availability, closing and reopening.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setAccessProvider, setClock } from '#kit'
import { call, person, server, testAccess } from '../../../../tests/integration/helpers'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import grid from '../../server/api/rehearsals/productions/[id]/availability.get'
import ask from '../../server/api/rehearsals/productions/[id]/availability/ask.post'
import close from '../../server/api/rehearsals/productions/[id]/availability/close.post'
import { NOV_24, castMember, env, grantedManager, ok, positions, production, ready } from './stage'

const more = server({
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
  'GET /api/rehearsals/productions/:id/availability': grid,
  'POST /api/rehearsals/productions/:id/availability/ask': ask,
  'POST /api/rehearsals/productions/:id/availability/close': close,
})
let lead = ''
const sm = () => person(['rehearsals.schedule.manage', 'spaces.booking.request'], { accountId: lead })
async function m<T = any>(method: string, path: string, body?: unknown, actor = sm()): Promise<{ status: number, body: T }> {
  const response = await call(more, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const code = (r: { body: any }) => r.body?.code ?? r.body?.data?.code
async function stated(accountId: string, date: string, from: string, until: string, level: 'busy' | 'maybe') {
  const stamp = Date.now()
  await env.DB.prepare('INSERT INTO availability_exceptions (id, account_id, first_date, last_date, from_local, until_local, level, reason, reason_shared, entered_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, \'Work\', 1, ?, ?, ?)')
    .bind(newId('avex'), accountId, date, date, from, until, level, accountId, stamp, stamp).run()
}
const london = (date: string, clock: string) => Date.parse(`${date}T${clock}:00Z`) // December: London is on UTC

beforeAll(async () => {
  await ready()
  await positions()
  lead = await grantedManager()
})
afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

async function team() {
  const { productionId } = await production()
  const [ann, ben, dan, eve] = await Promise.all(['Ann Able', 'Ben Baker', 'Dan Dunn', 'Eve East'].map(n => castMember(productionId, n)))
  const { unitId } = ok(await m('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '1.1' }))
  ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: [ann, ben, dan].map(accountId => ({ accountId, part: null })) }))
  return { productionId, ann: ann!, ben: ben!, dan: dan!, eve: eve! }
}

describe('the availability grid (P4; F2)', () => {
  it('gives each person a cell a day over four weeks of the period, worded against the usual call time, with reasons where shared', async () => {
    setClock(NOV_24)
    const { productionId, ann, ben, dan } = await team()
    await stated(ann, '2026-12-08', '00:00', '23:59', 'busy')
    await stated(ben, '2026-12-08', '17:00', '20:00', 'busy')
    await stated(dan, '2026-12-09', '19:00', '22:00', 'maybe')

    const g = ok(await m('GET', `/api/rehearsals/productions/${productionId}/availability?from=2026-12-07`))
    expect(g.days).toHaveLength(25)
    expect(g.days[0]).toBe('2026-12-07')
    expect(g.days.at(-1)).toBe('2026-12-31')
    expect(g.period).toEqual({ first: '2026-12-01', last: '2026-12-31' })
    expect(g.people.map((p: { name: string }) => p.name)).toEqual(['Ann Able', 'Ben Baker', 'Dan Dunn'])
    expect(g.hidden).toBe(1)
    const [a, b, d] = g.people
    expect(a.cells[1]).toEqual({ level: 'busy', word: 'out', from: null, until: null, reason: 'Work' })
    expect(b.cells[1]).toEqual({ level: 'busy', word: 'late', from: null, until: london('2026-12-08', '20:00'), reason: 'Work' })
    expect(d.cells[2]).toEqual({ level: 'maybe', word: 'out', from: null, until: null, reason: 'Work' })
    expect(a.cells[0]).toEqual({ level: 'unknown' })
    expect(g.request).toBeNull()

    expect((await m('GET', `/api/rehearsals/productions/${productionId}/availability?from=2027-01-04`)).status).toBe(422)
    expect((await m('GET', `/api/rehearsals/productions/${productionId}/availability?from=2026-12-07`, undefined, person([], { accountId: ann }))).status).toBe(403)
  })
})

describe('asking the team (F1)', () => {
  it('asks everyone on the team once, closes the request, and asks again', async () => {
    setClock(NOV_24)
    const { productionId } = await team()
    expect(code(await m('POST', `/api/rehearsals/productions/${productionId}/availability/ask`, { dueOn: '2026-11-01', message: null }))).toBe('availability.request.due-past')
    const asked = ok(await m('POST', `/api/rehearsals/productions/${productionId}/availability/ask`, { dueOn: '2026-11-30', message: 'Tell us your conflicts.' }))
    expect(asked).toMatchObject({ asked: 4 })
    const open = ok(await m('GET', `/api/rehearsals/productions/${productionId}/availability?from=2026-12-01`)).request
    expect(open).toMatchObject({ state: 'open', dueOn: '2026-11-30', counts: { asked: 4, answered: 0 } })
    expect(code(await m('POST', `/api/rehearsals/productions/${productionId}/availability/ask`, { dueOn: '2026-11-30', message: null }))).toBe('rehearsals.availability.asked')

    ok(await m('POST', `/api/rehearsals/productions/${productionId}/availability/close`, {}))
    expect(ok(await m('GET', `/api/rehearsals/productions/${productionId}/availability?from=2026-12-01`)).request).toMatchObject({ state: 'closed' })
    ok(await m('POST', `/api/rehearsals/productions/${productionId}/availability/ask`, { dueOn: '2026-12-02', message: null }))
    expect(ok(await m('GET', `/api/rehearsals/productions/${productionId}/availability?from=2026-12-01`)).request).toMatchObject({ state: 'open', dueOn: '2026-12-02' })

    expect((await m('POST', `/api/rehearsals/productions/${productionId}/availability/close`, {}, person(['rehearsals.schedule.view']))).status).toBe(403)
  })
})
