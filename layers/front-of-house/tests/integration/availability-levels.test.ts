// FH-48's soft use of Availability: the rota grid marks each person on an occasion shift by how available
// they said they are then, and Add a person says it beside each name found, only for people the viewer
// may plan for. With Availability off, nothing shows.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { person, rows, setModule } from '../../../../tests/integration/helpers'
import { NOV_16, duty, manager, ready, req } from './stage'

const DAY = '2027-08-01'
const planner = person([...(manager.grants ?? []).map(g => g.ability), 'availability.find.anyone'])
let shiftId = ''
let busy = ''
let silent = ''

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', 0, 0)', id, name)
  return id
}
const cell = async (actor = planner) => {
  const answer = await req('GET', `/api/front-of-house/grid?from=${DAY}&to=${DAY}`, undefined, actor)
  expect(answer.status, JSON.stringify(answer.body)).toBe(200)
  const grid = answer.body
  return grid.rows.flatMap((r: { cells: Record<string, { id: string, people: unknown[] }[]> }) => r.cells[DAY] ?? []).find((s: { id: string }) => s.id === shiftId)
}

beforeAll(async () => {
  await ready()
  setClock(NOV_16)
  const venue = await req('POST', '/api/core/venues', { name: 'Levels hall' })
  const steward = await duty('Levels steward')
  const template = await req('POST', '/api/front-of-house/rota-templates', { name: 'Levels night', lines: [{ dutyId: steward, places: 3 }] })
  const made = await req('POST', '/api/front-of-house/batches', { templateId: template.body.templateId, venueId: venue.body.venueId, spaceId: venue.body.spaceId, title: 'Levels', days: [DAY], callTime: '18:00', endTime: '23:00' })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  shiftId = made.body.shiftIds[0]
  busy = await account('Bea Levelbusy')
  silent = await account('Sid Levelquiet')
  for (const accountId of [busy, silent]) expect((await req('POST', `/api/front-of-house/shifts/${shiftId}/assign`, { accountId, override: true })).status).toBe(200)
  await rows('INSERT INTO availability_exceptions (id, account_id, first_date, last_date, level, reason, entered_by, created_at, updated_at) VALUES (?, ?, ?, ?, \'busy\', \'A wedding\', ?, 0, 0)', newId('avex'), busy, DAY, DAY, busy)
})
afterAll(() => setModule('availability', false))

describe('levels on the rota (FH-48)', () => {
  it('shows nothing while Availability is off', async () => {
    expect((await cell()).people).toEqual([{ name: 'Bea Levelbusy', level: null }, { name: 'Sid Levelquiet', level: null }])
  })

  it('marks each person on the grid, never the reason, and only for someone who may plan for them', async () => {
    await setModule('availability', true)
    const shown = await cell()
    expect(shown.people).toEqual([{ name: 'Bea Levelbusy', level: 'busy' }, { name: 'Sid Levelquiet', level: 'unknown' }])
    expect(JSON.stringify(shown)).not.toContain('wedding')
    expect((await cell(manager)).people).toEqual([{ name: 'Bea Levelbusy', level: null }, { name: 'Sid Levelquiet', level: null }])
  })

  it('says it beside each name in Add a person', async () => {
    await setModule('availability', true)
    const found = await req('GET', `/api/front-of-house/shifts/${shiftId}/people?q=Levelbusy`, undefined, planner)
    expect(found.body.people).toEqual([expect.objectContaining({ id: busy, note: 'Said they are busy' })])
    expect((await req('GET', `/api/front-of-house/shifts/${shiftId}/people?q=Levelbusy`)).body.people[0].note).toBeUndefined()
  })
})
