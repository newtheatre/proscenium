// PP-19 and rule P3: a drop-in entry, such as an exhibition, is placed across the board's opening
// hours of the day it is dropped on, whatever its running time, and keeps to a day's hours when moved.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, rows, server } from '../../../../tests/integration/helpers'
import placementsPost from '../../server/api/programme-planning/plans/[id]/placements.post'
import placementPatch from '../../server/api/programme-planning/plans/[id]/placements/[performance].patch'
import pencilsPost from '../../server/api/programme-planning/plans/[id]/pencils.post'
import entryPatch from '../../server/api/programme-planning/entries/[entry]/index.patch'
import { production, programmer, req as staged, season, started, venue } from './stage'

const app = server({
  'POST /api/programme-planning/plans/:id/placements': placementsPost,
  'PATCH /api/programme-planning/plans/:id/placements/:performance': placementPatch,
  'POST /api/programme-planning/plans/:id/pencils': pencilsPost,
  'PATCH /api/programme-planning/entries/:entry': entryPatch,
})
async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  if (path.endsWith('/entries') || path.includes('/board')) return staged(actor, method, path, body)
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

// The plan's day runs from 09:00 to midnight, and January in London is on UTC.
const at = (day: number, hour: number, minute = 0) => Date.UTC(2027, 0, day, hour, minute)
let halls = 0
const version = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version

describe('drop-in entries', () => {
  it('places a drop-in across the day\'s opening hours and keeps it to a day\'s hours when moved', async () => {
    const s = await season()
    const planId = await started(s.slug)
    const { spaceId } = await venue(`Gallery ${++halls}`)
    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Prints', kind: 'event', shape: 'drop-in' })).body.entryId as string
    await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ? WHERE id = ?', await production(s.id, { title: 'Prints' }), entryId)

    const placed = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/placements`, { entryId, spaceId, startsAt: at(14, 15, 30), version: await version(planId) })
    expect(placed.status, JSON.stringify(placed.body)).toBe(200)
    const times = async () => (await rows<{ starts_at: number, ends_at: number, shape: string }>('SELECT starts_at, ends_at, shape FROM core_performances WHERE id = ?', placed.body.performanceId))[0]
    expect(await times()).toEqual({ starts_at: at(14, 9), ends_at: at(15, 0), shape: 'drop-in' })

    const moved = await req(programmer, 'PATCH', `/api/programme-planning/plans/${planId}/placements/${placed.body.performanceId}`, { spaceId, startsAt: at(16, 20), version: await version(planId) })
    expect(moved.status, JSON.stringify(moved.body)).toBe(200)
    expect(await times()).toEqual({ starts_at: at(16, 9), ends_at: at(17, 0), shape: 'drop-in' })
  })

  it('pencils a drop-in candidate across the day without a running time, and the shape can be changed on the entry', async () => {
    const s = await season()
    const planId = await started(s.slug)
    const { spaceId } = await venue(`Gallery ${++halls}`)
    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Open studio', kind: 'event' })).body.entryId as string
    const changed = await req(programmer, 'PATCH', `/api/programme-planning/entries/${entryId}`, { shape: 'drop-in' })
    expect(changed.status, JSON.stringify(changed.body)).toBe(200)
    const pencilled = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/pencils`, { entryId, spaceId, startsAt: at(20, 11), version: await version(planId) })
    expect(pencilled.status, JSON.stringify(pencilled.body)).toBe(200)
    expect(await rows('SELECT starts_at, ends_at FROM programme_planning_pencils WHERE id = ?', pencilled.body.pencilId)).toEqual([{ starts_at: at(20, 9), ends_at: at(21, 0) }])
  })
})
