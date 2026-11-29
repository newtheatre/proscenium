// FE-22, L1 and L2: festival control's tiles (AT-1), what it says without door counts (AT-3), and a
// space's Live sheet for the current festival's day.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import controlGet from '../../server/api/festival/control/[id].get'
import liveGet from '../../server/api/festival/live/[space].get'
import { director, production, req, season, showing, space } from './stage'

const app = server({ 'GET /api/festival/control/:id': controlGet, 'GET /api/festival/live/:space': liveGet })
const manager = person(['festival.control.view'])
const sheetReader = person(['festival.sheet.view'])
const HOUR = 3_600_000
const NOON = Date.UTC(2031, 2, 4, 12)

async function ask<T = any>(actor: ReturnType<typeof person>, path: string): Promise<{ status: number, body: T }> {
  const response = await call(app, 'GET', path, { actor, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function running() {
  const s = await season({ startsOn: '2031-03-01', endsOn: '2031-03-10' })
  const made = await req(director, 'POST', '/api/festival/festivals', { seasonId: s.id })
  const id = made.body.festivalId as string
  await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: ['2031-03-04', '2031-03-05'].map(operatingDay => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null })) })
  const [hall, yard, quiet, hidden] = [await space('Control hall'), await space('Control yard'), await space('Control quiet'), await space('Control hidden')]
  await req(director, 'PUT', `/api/festival/festivals/${id}/columns`, { columns: [hall, yard, quiet, hidden].map((c, i) => ({ spaceId: c.spaceId, shortLabel: null, colour: null, shown: i < 3 })) })
  await rows('UPDATE festival_festivals SET state = \'announced\', announced_at = 1 WHERE id = ?', id)
  const act = await production(s.id, { title: 'Control act' })
  const inHall = await showing(act.id, hall, { startsAt: NOON - HOUR, endsAt: NOON + HOUR, day: '2031-03-04' })
  const laterHall = await showing(act.id, hall, { startsAt: NOON + 2 * HOUR, endsAt: NOON + 3 * HOUR, day: '2031-03-04' })
  const inYard = await showing(act.id, yard, { startsAt: NOON - 2 * HOUR, endsAt: NOON + 4 * HOUR, day: '2031-03-04', shape: 'drop-in' })
  await showing(act.id, hidden, { startsAt: NOON - HOUR, endsAt: NOON + HOUR, day: '2031-03-04' })
  await rows('UPDATE core_performances SET capacity = ? WHERE id = ?', 80, inHall)
  await rows('UPDATE core_performances SET capacity = ? WHERE id = ?', 50, inYard)
  return { id, hall, yard, quiet, inHall, laterHall, inYard }
}

async function counted(performanceId: string, quantity: number) {
  await rows('INSERT INTO box_office_headcount_taps (id, performance_id, kind, quantity, tapped_by, tapped_at, received_at, offline) VALUES (?, ?, \'in\', ?, ?, ?, ?, 0)',
    newId('hct'), performanceId, quantity, newId('acc'), NOON - HOUR, NOON - HOUR)
}

beforeAll(() => {
  setClock(NOON)
})

describe('festival control (FE-22)', () => {
  it('opens on the running festival with a tile per shown column, now and next, amber and red from the door counts', async () => {
    await setModule('box-office', true)
    const f = await running()
    for (let n = 0; n < 4; n++) await counted(f.inHall, 18)
    for (let n = 0; n < 5; n++) await counted(f.inYard, 10)
    const res = await ask(manager, '/api/festival/control/current')
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect(res.body).toMatchObject({ festival: { id: f.id }, day: '2031-03-04', running: true, counting: true })
    expect(res.body.tiles.map((t: { spaceId: string }) => t.spaceId)).toEqual([f.hall.spaceId, f.yard.spaceId, f.quiet.spaceId])
    const [hall, yard, quiet] = res.body.tiles
    expect(hall).toMatchObject({ inside: 72, capacity: 80, state: 'warn', next: { id: f.laterHall } })
    expect(hall.now.map((i: { id: string }) => i.id)).toEqual([f.inHall])
    expect(yard).toMatchObject({ inside: 50, capacity: 50, state: 'full', next: null })
    expect(quiet).toMatchObject({ now: [], inside: null, state: 'unknown' })
    expect((await ask(manager, `/api/festival/control/${f.id}`)).body.festival.id).toBe(f.id)
  })

  it('control-no-counts: with no headcount contributor it says no counts, never zero (AT-3)', async () => {
    await setModule('box-office', false)
    try {
      const res = await ask(manager, '/api/festival/control/current')
      expect(res.body.counting).toBe(false)
      expect(res.body.tiles.every((t: { inside: number | null }) => t.inside === null)).toBe(true)
    }
    finally {
      await setModule('box-office', true)
    }
  })

  it('is refused without festival control, and reads nothing before any festival', async () => {
    expect((await ask(sheetReader, '/api/festival/control/current')).status).toBe(403)
    setClock(Date.UTC(2032, 0, 10, 12))
    try {
      expect((await ask(manager, '/api/festival/control/current')).body).toMatchObject({ festival: null, day: null, tiles: [] })
    }
    finally {
      setClock(NOON)
    }
  })
})

describe('a space\'s Live sheet (L2)', () => {
  it('gives the current festival\'s sheet for the space today', async () => {
    const res = await ask(sheetReader, `/api/festival/live/${(await rows<{ space_id: string }>('SELECT p.space_id FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id WHERE pr.title = ? AND p.shape = \'drop-in\' AND p.operating_day = \'2031-03-04\' LIMIT 1', 'Control act'))[0]!.space_id}`)
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect(res.body).toMatchObject({ running: true, sheet: { operatingDay: '2031-03-04' } })
    expect(res.body.sheet.running).toHaveLength(1)
    expect(res.body.refreshMs).toBe(30_000)
  })
})
