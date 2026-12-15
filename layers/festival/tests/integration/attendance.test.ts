// FE-23, AT-2, AT-3: attendance by day, space, collection and production from Box office's door
// counter and Festival's stars, the download audited, and what it says without door counts.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import attendanceGet from '../../server/api/festival/attendance/[id].get'
import downloadGet from '../../server/api/festival/attendance/[id]/download.get'
import stars from '../../server/contributions/core.measure/stars'
import { director, production, req, season, showing, space } from './stage'

const app = server({ 'GET /api/festival/attendance/:id': attendanceGet, 'GET /api/festival/attendance/:id/download': downloadGet })
const viewer = person(['festival.attendance.view'])
const HOUR = 3_600_000
const JUNE_12 = Date.UTC(2028, 5, 12, 11)
let strands = 0

async function ask(actor: ReturnType<typeof person>, path: string) {
  const response = await call(app, 'GET', path, { actor, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, type: response.headers.get('content-type') ?? '', text: await response.text() }
}

async function festival() {
  const s = await season({ startsOn: '2028-06-10', endsOn: '2028-06-20' })
  const made = await req(director, 'POST', '/api/festival/festivals', { seasonId: s.id })
  const id = made.body.festivalId as string
  await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: ['2028-06-12', '2028-06-13'].map(operatingDay => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null })) })
  const hall = await space('Attendance hall')
  const yard = await space('Attendance yard')
  const play = await production(s.id, { title: 'Attendance play' })
  const show = await production(s.id, { title: 'Attendance show' })
  const a = await showing(play.id, hall, { startsAt: JUNE_12, endsAt: JUNE_12 + HOUR, day: '2028-06-12' })
  const b = await showing(show.id, yard, { startsAt: JUNE_12 + 2 * HOUR, endsAt: JUNE_12 + 3 * HOUR, day: '2028-06-12' })
  const c = await showing(show.id, yard, { startsAt: JUNE_12 + 26 * HOUR, endsAt: JUNE_12 + 27 * HOUR, day: '2028-06-13' })
  const collection = newId('col')
  await rows('INSERT INTO core_collections (id, slug, name, colour, state, created_at) VALUES (?, ?, ?, \'#1d4ed8\', \'published\', 0)', collection, collection, `Attendance strand ${++strands}`)
  await rows('INSERT INTO core_collection_productions (collection_id, production_id) VALUES (?, ?), (?, ?)', collection, play.id, collection, show.id)
  for (const [performanceId, quantity] of [[a, 30], [b, 12], [c, 8]] as const) {
    await rows('INSERT INTO box_office_headcount_taps (id, performance_id, kind, quantity, tapped_by, tapped_at, received_at, offline) VALUES (?, ?, \'in\', ?, ?, ?, ?, 0)', newId('hct'), performanceId, quantity, newId('acc'), JUNE_12, JUNE_12)
  }
  for (const performanceId of [a, a, b]) {
    await rows('INSERT INTO festival_plan_entries (account_id, performance_id, festival_id, came_from, created_at, updated_at) VALUES (?, ?, ?, \'star\', 0, 0)', newId('acc'), performanceId, id)
  }
  return { id, hall, yard, play, show, collection }
}

describe('attendance (FE-23)', () => {
  it('gives counted in and stars by day, space, collection and production, with totals', async () => {
    await setModule('box-office', true)
    const f = await festival()
    const res = await ask(viewer, `/api/festival/attendance/${f.id}`)
    expect(res.status, res.text).toBe(200)
    const view = JSON.parse(res.text)
    expect(view).toMatchObject({ from: '2028-06-12', to: '2028-06-13', doors: 'ok', total: { countedIn: 50, admitted: 0, stars: 3 } })
    expect(view.tables.day.map((r: { key: string, countedIn: number }) => [r.key, r.countedIn])).toEqual([['2028-06-12', 42], ['2028-06-13', 8]])
    expect(view.tables.space.map((r: { key: string, countedIn: number, stars: number }) => [r.key, r.countedIn, r.stars])).toEqual([[f.hall.spaceId, 30, 2], [f.yard.spaceId, 20, 1]])
    expect(view.tables.production.map((r: { label: string, countedIn: number }) => [r.label, r.countedIn])).toEqual([['Attendance play', 30], ['Attendance show', 20]])
    expect(view.tables.collection).toEqual([expect.objectContaining({ key: f.collection, label: 'Attendance strand 1', countedIn: 50, stars: 3 })])
    expect((await ask(person([]), `/api/festival/attendance/${f.id}`)).status).toBe(403)
  })

  it('downloads the tables as CSV and audits the download', async () => {
    const f = await festival()
    const res = await ask(viewer, `/api/festival/attendance/${f.id}/download`)
    expect(res.status, res.text).toBe(200)
    expect(res.type).toContain('text/csv')
    expect(res.text.split('\r\n')[0]).toBe('Breakdown,Name,Tickets scanned,Counted in,Stars')
    expect(res.text).toContain('By space,Attendance hall')
    expect(await rows('SELECT 1 FROM core_audit WHERE action = \'export\' AND record_id = ?', f.id)).toHaveLength(1)
  })

  it('says no door counts are taken with Box office off, never nought (AT-3)', async () => {
    const f = await festival()
    await setModule('box-office', false)
    try {
      const view = JSON.parse((await ask(viewer, `/api/festival/attendance/${f.id}`)).text)
      expect(view).toMatchObject({ doors: 'module-off', total: { countedIn: null, admitted: null, stars: 3 } })
    }
    finally {
      await setModule('box-office', true)
    }
  })

  it('stars: a figure by performance keys, counted from plans', async () => {
    const f = await festival()
    const seasonId = (await rows<{ season_id: string }>('SELECT season_id FROM festival_festivals WHERE id = ?', f.id))[0]!.season_id
    const read = await inContext(() => stars.read!({ from: '2028-06-12', to: '2028-06-13', scope: { season: seasonId }, by: ['day'] }))
    expect(read).toEqual({ rows: expect.arrayContaining([{ keys: { day: '2028-06-12' }, value: 3 }]) })
    const byCollection = await inContext(() => stars.read!({ from: '2028-06-12', to: '2028-06-13', scope: { season: seasonId }, by: ['collection'] }))
    expect(byCollection).toEqual({ rows: [{ keys: { collection: f.collection }, value: 3 }] })
  })
})
