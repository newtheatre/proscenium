// FH-54 (R3-27): each person's minutes and shifts worked, read only through Reports with
// front-of-house.person-hours.read, audited: worked assignments, and confirmed ones once the shift ended.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, nowMs, setClock, type Actor } from '#kit'
import { runInContext } from '#kit/context'
import { isRefusal } from '#kit/refusal'
import type { PersonMeasureQuery } from '#kit/measures'
import { readPersonMeasure } from '../../../core/server/measures/people'
import { env, keptOff, person, rows, setModule } from '../../../../tests/integration/helpers'
import { MINUTE, duty, performance, ready, shift, shiftRow } from './stage'

const reader = person(['reports.people.view', 'front-of-house.person-hours.read'])
const read = (id: string, query: PersonMeasureQuery, who: Actor = reader) => {
  const actor = { ...who, reassertedAt: nowMs() }
  return runInContext({ env, actor, cache: {}, requestId: newId('req'), module: 'reports' }, () => readPersonMeasure(id, query, actor))
}
const assign = (shiftId: string, accountId: string, state: string, minutes: number | null = null) =>
  rows('INSERT INTO front_of_house_assignments (id, shift_id, account_id, state, source, minutes_worked, created_at, updated_at) VALUES (?, ?, ?, ?, \'assigned\', ?, 0, 0)', newId('asg'), shiftId, accountId, state, minutes)
const ours = (people: string[]) => (answer: Awaited<ReturnType<typeof read>>) =>
  answer.state === 'ok' ? answer.rows.filter(r => people.includes(r.person)).sort((a, b) => a.value - b.value || a.person.localeCompare(b.person)) : answer

beforeAll(async () => {
  await ready()
  await setModule('reports', true)
})
afterAll(async () => {
  setClock(undefined)
  await setModule('reports', false)
})

describe('minutes and shifts worked per person (FH-54)', () => {
  it.skipIf(keptOff('reports'))('counts worked shifts and confirmed ones that have ended, by performance when asked, only for Reports with the ability', async () => {
    const show = await performance()
    const shiftId = await shift(show.id, await duty('Usher'), 6)
    const row = await shiftRow(shiftId)
    const length = ((row.ends_at as number) - (row.call_at as number)) / MINUTE
    const [ann, ben, cat, dan] = [newId('acc'), newId('acc'), newId('acc'), newId('acc')]
    await assign(shiftId, ann, 'worked', 150)
    await assign(shiftId, ben, 'confirmed')
    await assign(shiftId, cat, 'no_show')
    await assign(shiftId, dan, 'requested')
    const day = new Date(show.startsAt).toISOString().slice(0, 10)
    const people = ours([ann, ben, cat, dan])

    setClock(show.startsAt)
    expect(people(await read('front-of-house.minutes-worked', { from: day, to: day }))).toEqual([{ person: ann, value: 150 }])
    setClock((row.ends_at as number) + MINUTE)
    expect(people(await read('front-of-house.minutes-worked', { from: day, to: day }))).toEqual([{ person: ann, value: 150 }, { person: ben, value: length }].sort((a, b) => a.value - b.value || a.person.localeCompare(b.person)))
    expect(people(await read('front-of-house.shifts-worked', { from: day, to: day, by: 'performance' })))
      .toEqual([{ person: ann, value: 1, keys: { performance: show.id } }, { person: ben, value: 1, keys: { performance: show.id } }].sort((a, b) => a.person.localeCompare(b.person)))
    const [audit] = await rows<{ ability: string }>('SELECT ability FROM core_audit WHERE actor_account_id = ? AND action = \'read\'', reader.accountId!)
    expect(audit).toEqual({ ability: 'front-of-house.person-hours.read' })

    const refused = await read('front-of-house.shifts-worked', { from: day, to: day }, person(['reports.people.view'])).then(() => null, (e: unknown) => isRefusal(e) ? e.code : e)
    expect(refused).toBe('core.access.denied')
  })
})
