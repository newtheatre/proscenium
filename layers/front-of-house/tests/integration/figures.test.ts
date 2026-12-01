// REP-19 (Reports part 4, FH-45): Front of house's figures as aggregates: places, filled, unfilled,
// no-shows, time worked and volunteers by duty; incidents by kind and severity, with or without a performance.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { readMeasure } from '#modules/core'
import { readyMadeFor } from '../../../reports/server/ready-made'
import { inContext, keptOff, person, rows, setModule } from '../../../../tests/integration/helpers'
import { MINUTE, duty, performance, ready, shift, shiftRow, type Made } from './stage'

const reader = person(['front-of-house.shift.view', 'front-of-house.night-report.view'])
type Query = Partial<Parameters<typeof readMeasure>[1]>
const read = async (id: string, show: Made, query: Query = {}) => {
  const day = new Date(show.startsAt).toISOString().slice(0, 10)
  const answer = await inContext(() => readMeasure(`front-of-house.${id}`, { from: day, to: day, by: [], scope: { performance: show.id }, ...query }, reader), reader)
  return answer.state === 'ok' ? answer.rows.map(r => ({ ...r.keys, value: r.value })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : answer
}
const length = async (id: string) => {
  const r = await shiftRow(id)
  return ((r.ends_at as number) - (r.call_at as number)) / MINUTE
}
const assign = (shiftId: string, state: string, minutes: number | null = null, accountId = newId('acc')) =>
  rows('INSERT INTO front_of_house_assignments (id, shift_id, account_id, state, source, minutes_worked, created_at, updated_at) VALUES (?, ?, ?, ?, \'assigned\', ?, 0, 0)', newId('asg'), shiftId, accountId, state, minutes).then(() => accountId)
let numbered = 9000
const incident = (at: number, values: { kind: string, severity: string, performanceId?: string, venueId?: string }) =>
  rows(`INSERT INTO front_of_house_incidents (id, number, year, kind, severity, state, performance_id, venue_id, occurred_at, what_happened, reported_by, reported_at, created_at, updated_at)
    VALUES (?, ?, 2027, ?, ?, 'reported', ?, ?, ?, 'Something happened', 'acc_reporter', ?, 0, 0)`, newId('inc'), ++numbered, values.kind, values.severity, values.performanceId ?? null, values.venueId ?? null, at, at)

beforeAll(async () => {
  await ready()
  await setModule('reports', true)
})
afterAll(async () => {
  setClock(undefined)
  await setModule('reports', false)
})

it.skipIf(keptOff('reports'))('offers the ready-made Volunteers and Incidents reports to someone who may read their figures', async () => {
  const viewer = person(['reports.report.view', 'front-of-house.shift.view', 'front-of-house.night-report.view'])
  const ids = (await inContext(() => readyMadeFor(viewer), viewer)).map(r => r.report.id)
  expect(ids).toEqual(expect.arrayContaining(['front-of-house.volunteers', 'front-of-house.incidents']))
})

describe('volunteers (REP-19)', () => {
  it('counts places, who filled them, who came and the time worked, by duty, leaving drafts out', async () => {
    const show = await performance()
    const [usher, bar] = [await duty('Usher'), await duty('Bar')]
    const [ushers, barShift] = [await shift(show.id, usher, 3), await shift(show.id, bar, 2)]
    await shift(show.id, await duty('Draft'), 4, false)
    const ann = await assign(ushers, 'worked', 150)
    await assign(ushers, 'confirmed')
    await assign(ushers, 'no_show')
    await assign(ushers, 'requested')
    await assign(barShift, 'worked', null, ann)
    const byDuty = { by: ['front-of-house.duty' as const] }

    setClock(show.startsAt)
    expect(await read('volunteers', show)).toEqual([{ value: 1 }])
    setClock(show.endsAt + 120 * MINUTE)
    expect(await read('shifts', show, byDuty)).toEqual([{ 'front-of-house.duty': bar, 'value': 2 }, { 'front-of-house.duty': usher, 'value': 3 }].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))))
    const one = async (id: string, dutyId: string) => (await read(id, show, { filter: { key: 'front-of-house.duty', values: [dutyId] } }) as { value: number }[])[0]!.value
    expect([await one('shifts-filled', usher), await one('shifts-unfilled', usher), await one('no-shows', usher)]).toEqual([3, 0, 1])
    expect([await one('shifts-filled', bar), await one('shifts-unfilled', bar), await one('no-shows', bar)]).toEqual([1, 1, 0])
    expect(await one('time-worked', usher)).toBe(150 + await length(ushers))
    expect(await one('time-worked', bar)).toBe(await length(barShift))
    // Ann worked both shifts and is one volunteer; the no-show and the request are none.
    expect(await read('volunteers', show)).toEqual([{ value: 2 }])
  })
})

describe('incidents (REP-19, FH-45)', () => {
  it('counts incidents by kind and severity, at a performance or only at its venue, and needs the ability', async () => {
    const show = await performance()
    await incident(show.startsAt + 30 * MINUTE, { kind: 'incident', severity: 'moderate', performanceId: show.id })
    await incident(show.startsAt + 40 * MINUTE, { kind: 'near_miss', severity: 'minor', performanceId: show.id })
    await incident(show.startsAt - 120 * MINUTE, { kind: 'incident', severity: 'minor', venueId: show.venueId })

    expect(await read('incidents', show, { by: ['front-of-house.incident-kind'] })).toEqual([{ 'front-of-house.incident-kind': 'incident', 'value': 1 }, { 'front-of-house.incident-kind': 'near_miss', 'value': 1 }])
    expect(await read('incidents', show, { by: ['front-of-house.severity', 'month'], scope: { venue: show.venueId } })).toEqual([
      { 'front-of-house.severity': 'minor', 'month': new Date(show.startsAt).toISOString().slice(0, 7), 'value': 2 },
      { 'front-of-house.severity': 'moderate', 'month': new Date(show.startsAt).toISOString().slice(0, 7), 'value': 1 },
    ])
    const day = new Date(show.startsAt).toISOString().slice(0, 10)
    const stranger = person(['front-of-house.shift.view'])
    const refused = await inContext(() => readMeasure('front-of-house.incidents', { from: day, to: day, by: [] }, stranger), stranger).then(a => a.state, (e: { code?: string }) => e.code)
    expect(refused).toBe('core.access.denied')
  })
})
