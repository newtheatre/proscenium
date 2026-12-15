// VD-1 to VD-5: which venue-day sheets exist, the running order, sections by ability and within their
// budget, and hand-over notes added, never edited, and pruned after the retention setting.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { call, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import listGet from '../../server/api/festival/sheet/[id].get'
import sheetGet from '../../server/api/festival/sheet/[id]/[space]/[date].get'
import notePost from '../../server/api/festival/sheet/[id]/[space]/[date]/notes.post'
import prune from '../../server/tasks/prune-notes'
import { readSection } from '../../server/sheets'
import { director, made, production, req, runTask, season, setting, showing, space } from './stage'

const sheetApp = server({
  'GET /api/festival/sheet/:id': listGet,
  'GET /api/festival/sheet/:id/:space/:date': sheetGet,
  'POST /api/festival/sheet/:id/:space/:date/notes': notePost,
})
const viewer = person(['festival.sheet.view'])
const writer = person(['festival.sheet.note'])
const crewViewer = person(['festival.sheet.view', 'front-of-house.shift.view'])
const HOUR = 3_600_000
const NOON = Date.UTC(2027, 5, 12, 11)

async function ask<T = any>(actor: ReturnType<typeof person> | null, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(sheetApp, method, path, { actor: actor ?? undefined, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function festival() {
  const s = await season()
  const id = await made(s.id)
  await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: ['2027-06-12', '2027-06-13'].map(operatingDay => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null })) })
  const hall = await space('Sheet hall')
  const yard = await space('Sheet yard')
  await req(director, 'PUT', `/api/festival/festivals/${id}/columns`, { columns: [{ spaceId: hall.spaceId, shortLabel: null, colour: null, shown: true }] })
  const act = await production(s.id, { title: 'Sheet act' })
  const timed = await showing(act.id, yard, { startsAt: NOON + 2 * HOUR, endsAt: NOON + 3 * HOUR, day: '2027-06-12' })
  const open = await showing(act.id, yard, { startsAt: NOON, endsAt: NOON + 5 * HOUR, day: '2027-06-12', shape: 'drop-in' })
  return { id, hall, yard, timed, open }
}

beforeAll(async () => {
  await setModule('front-of-house', true)
})

describe('which sheets exist (VD-1)', () => {
  it('lists every day for a column\'s space and the days a space has a performance', async () => {
    const f = await festival()
    const list = await ask(viewer, 'GET', `/api/festival/sheet/${f.id}`)
    expect(list.status, JSON.stringify(list.body)).toBe(200)
    expect(list.body.sheets.map((s: { spaceId: string, operatingDay: string, performances: number }) => [s.spaceId, s.operatingDay, s.performances])).toEqual(expect.arrayContaining([
      [f.hall.spaceId, '2027-06-12', 0], [f.yard.spaceId, '2027-06-12', 2], [f.hall.spaceId, '2027-06-13', 0],
    ]))
    expect(list.body.sheets).toHaveLength(3)
    expect((await ask(person([]), 'GET', `/api/festival/sheet/${f.id}`)).status).toBe(403)
    expect((await ask(viewer, 'GET', `/api/festival/sheet/${f.id}/${f.yard.spaceId}/2027-06-13`)).status).toBe(404)
    expect((await ask(viewer, 'GET', `/api/festival/sheet/${f.id}/${f.yard.spaceId}/2027-06-14`)).status).toBe(404)
  })
})

describe('a sheet (VD-2, VD-3)', () => {
  it('gives the running order with drop-in first, and a section only to holders of its ability', async () => {
    const f = await festival()
    const path = `/api/festival/sheet/${f.id}/${f.yard.spaceId}/2027-06-12`
    const seen = await ask(viewer, 'GET', path)
    expect(seen.status, JSON.stringify(seen.body)).toBe(200)
    expect(seen.body.running.map((r: { id: string }) => r.id)).toEqual([f.open, f.timed])
    expect(seen.body.sections.map((s: { id: string }) => s.id)).not.toContain('front-of-house.crew')
    expect(seen.body.canNote).toBe(false)
    const crew = await ask(crewViewer, 'GET', path)
    expect(crew.body.sections.find((s: { id: string }) => s.id === 'front-of-house.crew')).toMatchObject({ rows: [] })
  })

  it('cuts a slow section at two seconds and a failing one at once, as not available', async () => {
    const section = { label: 'x', columns: [], ability: 'x' }
    expect(await readSection({ ...section, rows: () => new Promise(resolve => setTimeout(() => resolve([['late']]), 2500)) }, 's', 'd')).toBeNull()
    expect(await readSection({ ...section, rows: () => Promise.reject(new Error('down')) }, 's', 'd')).toBeNull()
    expect(await readSection({ ...section, rows: async () => [['ok']] }, 's', 'd')).toEqual([['ok']])
  }, 10_000)
})

describe('notes (VD-5)', () => {
  it('adds notes for holders of note, newest first, and refuses viewers', async () => {
    const f = await festival()
    const path = `/api/festival/sheet/${f.id}/${f.hall.spaceId}/2027-06-12`
    expect((await ask(viewer, 'POST', `${path}/notes`, { body: 'Viewer note' })).status).toBe(403)
    expect((await ask(writer, 'POST', `${path}/notes`, { body: 'First note' })).status).toBe(200)
    expect((await ask(writer, 'POST', `${path}/notes`, { body: '' })).status).toBe(422)
    expect((await ask(writer, 'POST', `${path}/notes`, { body: 'x'.repeat(2001) })).status).toBe(422)
    await rows('UPDATE festival_day_notes SET created_at = created_at - 1000 WHERE body = ?', 'First note')
    expect((await ask(writer, 'POST', `${path}/notes`, { body: 'Second note' })).status).toBe(200)
    const sheet = await ask(writer, 'GET', path)
    expect(sheet.body.notes.map((n: { body: string }) => n.body)).toEqual(['Second note', 'First note'])
    expect(sheet.body.canNote).toBe(true)
    expect((await ask(writer, 'POST', `/api/festival/sheet/${f.id}/${f.yard.spaceId}/2027-06-13/notes`, { body: 'Nowhere' })).status).toBe(404)
  })

  it('prunes the notes of a festival over for longer than the retention setting', async () => {
    const f = await festival()
    await ask(writer, 'POST', `/api/festival/sheet/${f.id}/${f.hall.spaceId}/2027-06-12/notes`, { body: 'Kept for now' })
    await setting('festival.sheet.notes-keep-for', '30d')
    await runTask(prune)
    expect(await rows('SELECT id FROM festival_day_notes WHERE festival_id = ?', f.id)).toHaveLength(1)
    await rows('UPDATE festival_days SET operating_day = \'2025-06-12\' WHERE festival_id = ? AND operating_day = \'2027-06-12\'', f.id)
    await rows('UPDATE festival_days SET operating_day = \'2025-06-13\' WHERE festival_id = ? AND operating_day = \'2027-06-13\'', f.id)
    await runTask(prune)
    expect(await rows('SELECT id FROM festival_day_notes WHERE festival_id = ?', f.id)).toHaveLength(0)
    await setting('festival.sheet.notes-keep-for', '365d')
  })
})
