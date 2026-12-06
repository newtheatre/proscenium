// The set-wise bulk routes (ui-review proposal of 6 December 2026): the Rota page's Publish for ticked
// performances, the grid's Apply across venues and Add across cells, each one request in one unit.
import { beforeAll, describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { rows } from '../../../../tests/integration/helpers'
import { NOV_16, duty, performance, ready, req, shift } from './stage'

let templateId = ''
let steward = ''
let bar = ''
let hall = { venueId: '', spaceId: '' }
let studio = { venueId: '', spaceId: '' }

beforeAll(async () => {
  await ready()
  setClock(NOV_16)
  steward = await duty('Steward')
  bar = await duty('Bar')
  const t = await req('POST', '/api/front-of-house/rota-templates', { name: 'Bulk night', lines: [{ dutyId: steward, places: 3 }, { dutyId: bar, places: 2 }] })
  expect(t.status, JSON.stringify(t.body)).toBe(200)
  templateId = t.body.templateId
  hall = (await req('POST', '/api/core/venues', { name: 'Bulk hall' })).body
  studio = (await req('POST', '/api/core/venues', { name: 'Bulk studio' })).body
})

const states = async (ids: string[]) => (await rows<{ id: string, state: string }>('SELECT id, state FROM front_of_house_shifts WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids))).map(r => r.state)
const titled = (title: string) => rows<{ id: string, venue_id: string | null, duty_id: string, places: number, state: string, batch_id: string | null }>('SELECT id, venue_id, duty_id, places, state, batch_id FROM front_of_house_shifts WHERE title = ? ORDER BY call_at, duty_id', title)

describe('publishing the ticked performances', () => {
  it('publishes every draft of every performance named in one request', async () => {
    const [a, b, none] = [await performance(), await performance(), await performance()]
    const drafts = [await shift(a.id, steward, 2, false), await shift(a.id, bar, 1, false), await shift(b.id, steward, 2, false)]
    const published = await req('POST', '/api/front-of-house/performances/publish', { performanceIds: [a.id, b.id, none.id] })
    expect(published.status, JSON.stringify(published.body)).toBe(200)
    expect(published.body).toEqual({ published: 3, performances: 2 })
    expect(await states(drafts)).toEqual(['published', 'published', 'published'])
    // A second press finds nothing left to publish.
    expect((await req('POST', '/api/front-of-house/performances/publish', { performanceIds: [a.id, b.id] })).body).toEqual({ published: 0, performances: 0 })
  })

  it('keeps the one-performance route working, and refuses more performances than a bulk action names', async () => {
    const p = await performance()
    await shift(p.id, steward, 2, false)
    expect((await req('POST', `/api/front-of-house/performances/${p.id}/shifts/publish`, {})).body).toEqual({ published: 1 })
    const tooMany = Array.from({ length: 61 }, (_, i) => `prf_${i}`) // not-policy: one past the bound
    expect((await req('POST', '/api/front-of-house/performances/publish', { performanceIds: tooMany })).status).toBe(422)
  })
})

describe('the grid\'s Apply across venues', () => {
  const apply = (venues: unknown[], title: string) => req('POST', '/api/front-of-house/batches/bulk', { templateId, title, callTime: '18:00', endTime: '23:00', venues })

  it('makes a batch for each venue in one request', async () => {
    const made = await apply([{ venueId: hall.venueId, spaceId: hall.spaceId, days: ['2027-08-02', '2027-08-01'] }, { venueId: studio.venueId, days: ['2027-08-01'] }], 'Bulk apply')
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(made.body.made).toBe(6)
    expect(made.body.batches.map((b: { venueId: string, shiftIds: string[] }) => [b.venueId, b.shiftIds.length])).toEqual([[hall.venueId, 4], [studio.venueId, 2]])
    const batches = await rows<{ id: string, venue_id: string, made: number, days: string }>('SELECT id, venue_id, made, days FROM front_of_house_shift_batches WHERE title = ? ORDER BY made DESC', 'Bulk apply')
    expect(batches.map(b => [b.venue_id, b.made, b.days])).toEqual([[hall.venueId, 4, '["2027-08-01","2027-08-02"]'], [studio.venueId, 2, '["2027-08-01"]']])
    const shifts = await titled('Bulk apply')
    expect(shifts.every(s => s.state === 'draft')).toBe(true)
    expect(new Set(shifts.map(s => s.batch_id))).toEqual(new Set(batches.map(b => b.id)))
    expect(made.body.batches[0].batchId).toBe(batches[0]!.id)
  })

  it('makes none when one venue is refused, and refuses a venue named twice', async () => {
    const refused = await apply([{ venueId: hall.venueId, days: ['2027-08-03'] }, { venueId: studio.venueId, spaceId: hall.spaceId, days: ['2027-08-03'] }], 'Bulk refused')
    expect(refused.body.code).toBe('front-of-house.batch.space')
    expect(await rows('SELECT id FROM front_of_house_shift_batches WHERE title = ?', 'Bulk refused')).toHaveLength(0)
    expect(await titled('Bulk refused')).toHaveLength(0)
    const twice = await apply([{ venueId: hall.venueId, days: ['2027-08-04'] }, { venueId: hall.venueId, days: ['2027-08-05'] }], 'Bulk twice')
    expect(twice.body.code).toBe('front-of-house.batch.venues')
  })

  it('keeps the one-venue route answering as before', async () => {
    const one = await req('POST', '/api/front-of-house/batches', { templateId, venueId: hall.venueId, title: 'Bulk one', days: ['2027-08-06'], callTime: '18:00', endTime: '23:00' })
    expect(one.status, JSON.stringify(one.body)).toBe(200)
    expect(Object.keys(one.body).sort()).toEqual(['batchId', 'shiftIds'])
    expect(one.body.shiftIds).toHaveLength(2)
  })
})

describe('the grid\'s Add across cells', () => {
  const at = (day: number, hour: number) => Date.UTC(2027, 8, day, hour)
  const add = (shifts: unknown[], title: string) => req('POST', '/api/front-of-house/shifts/bulk', { title, places: 2, signUp: true, crewCallId: null, shifts })

  it('adds a draft shift for each cell in one request', async () => {
    const made = await add([
      { venueId: hall.venueId, dutyId: steward, callAt: at(1, 17), endsAt: at(1, 22) },
      { venueId: studio.venueId, dutyId: bar, callAt: at(2, 17), endsAt: at(2, 22) },
    ], 'Bulk add')
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(made.body.shiftIds).toHaveLength(2)
    const shifts = await titled('Bulk add')
    expect(shifts.map(s => [s.id, s.venue_id, s.duty_id, s.places, s.state, s.batch_id])).toEqual([
      [made.body.shiftIds[0], hall.venueId, steward, 2, 'draft', null],
      [made.body.shiftIds[1], studio.venueId, bar, 2, 'draft', null],
    ])
  })

  it('adds none when a duty is archived or a cell ends before it starts', async () => {
    const gone = await duty('Gone')
    expect((await req('POST', `/api/front-of-house/duties/${gone}/archive`, {})).status).toBe(200)
    const archived = await add([{ venueId: hall.venueId, dutyId: steward, callAt: at(3, 17), endsAt: at(3, 22) }, { venueId: hall.venueId, dutyId: gone, callAt: at(3, 17), endsAt: at(3, 22) }], 'Bulk archived')
    expect(archived.body.code).toBe('front-of-house.duty-archived')
    const backwards = await add([{ venueId: hall.venueId, dutyId: steward, callAt: at(4, 17), endsAt: at(4, 22) }, { venueId: hall.venueId, dutyId: bar, callAt: at(4, 22), endsAt: at(4, 17) }], 'Bulk backwards')
    expect(backwards.status).toBe(422)
    expect([...await titled('Bulk archived'), ...await titled('Bulk backwards')]).toHaveLength(0)
  })

  it('keeps the one-shift route working', async () => {
    const one = await req('POST', '/api/front-of-house/shifts', { title: 'Bulk single', venueId: hall.venueId, dutyId: steward, places: 1, callAt: at(5, 17), endsAt: at(5, 22) })
    expect(one.status, JSON.stringify(one.body)).toBe(200)
    expect(await titled('Bulk single')).toHaveLength(1)
  })
})
