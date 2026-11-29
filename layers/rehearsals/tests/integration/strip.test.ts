// The planner's unavailable strip (P1; rule F2): for each day of the week shown, who has said they are
// busy over the usual call time, worded against it; maybe and unknown show nothing, and nobody's reason.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setAccessProvider, setClock } from '#kit'
import { call, person, server, testAccess } from '../../../../tests/integration/helpers'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import strip from '../../server/api/rehearsals/productions/[id]/unavailable.get'
import { NOV_24, castMember, env, grantedManager, ok, positions, production, ready } from './stage'

const more = server({
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
  'GET /api/rehearsals/productions/:id/unavailable': strip,
})
let lead = ''
const sm = () => person(['rehearsals.schedule.manage', 'spaces.booking.request'], { accountId: lead })
async function m<T = any>(method: string, path: string, body?: unknown, actor = sm()): Promise<{ status: number, body: T }> {
  const response = await call(more, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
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

describe('the unavailable strip (P1; F2)', () => {
  it('words each busy person against the usual call time, day by day, and leaves out maybe and those it may not plan for', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const names = ['Ann Able', 'Ben Baker', 'Cat Cole', 'Dan Dunn', 'Eve East', 'Fay Fox']
    const [ann, ben, cat, dan, eve, fay] = await Promise.all(names.map(n => castMember(productionId, n)))
    const { unitId } = ok(await m('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '1.1' }))
    ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: [ann, ben, cat, dan, fay].map(accountId => ({ accountId, part: null })) }))
    await stated(ann!, '2026-12-08', '00:00', '23:59', 'busy')
    await stated(ben!, '2026-12-08', '17:00', '20:00', 'busy')
    await stated(cat!, '2026-12-08', '21:00', '23:00', 'busy')
    await stated(dan!, '2026-12-08', '19:00', '22:00', 'maybe')
    await stated(eve!, '2026-12-08', '19:00', '22:00', 'busy')
    await stated(fay!, '2026-12-10', '20:00', '20:30', 'busy')

    const week = ok(await m('GET', `/api/rehearsals/productions/${productionId}/unavailable?week=2026-12-07`))
    expect(week.days.map((d: { day: string }) => d.day)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
    expect(week.days[1].people).toEqual([
      { accountId: ann, name: 'Ann Able', word: 'out', from: null, until: null },
      { accountId: ben, name: 'Ben Baker', word: 'late', from: null, until: london('2026-12-08', '20:00') },
      { accountId: cat, name: 'Cat Cole', word: 'leaves', from: london('2026-12-08', '21:00'), until: null },
    ])
    expect(week.days[3].people).toEqual([{ accountId: fay, name: 'Fay Fox', word: 'away', from: london('2026-12-10', '20:00'), until: london('2026-12-10', '20:30') }])
    expect(week.days[0].people).toEqual([])
    expect(week.hidden).toBe(1)
    expect(JSON.stringify(week)).not.toContain('Work')

    expect((await m('GET', `/api/rehearsals/productions/${productionId}/unavailable?week=12-08`)).status).toBe(422)
    expect((await m('GET', `/api/rehearsals/productions/${productionId}/unavailable?week=2026-12-07`, undefined, person([], { accountId: ann }))).status).toBe(403)
  })
})
