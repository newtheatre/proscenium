// Screens 7 and 8 (PP-17, rule P4's slots): offered slots on a plan, made from a pattern of start times
// over a run of days, edited against the board's version and kept while they are in use.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, env, rows, server } from '../../../../tests/integration/helpers'
import slotsGet from '../../server/api/programme-planning/plans/[id]/slots.get'
import slotsPost from '../../server/api/programme-planning/plans/[id]/slots.post'
import slotPatch from '../../server/api/programme-planning/plans/[id]/slots/[slot].patch'
import slotDelete from '../../server/api/programme-planning/plans/[id]/slots/[slot].delete'
import { looker, production, programmer, req as staged, season, started, venue } from './stage'

const app = server({
  'GET /api/programme-planning/plans/:id/slots': slotsGet,
  'POST /api/programme-planning/plans/:id/slots': slotsPost,
  'PATCH /api/programme-planning/plans/:id/slots/:slot': slotPatch,
  'DELETE /api/programme-planning/plans/:id/slots/:slot': slotDelete,
})

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  if (path.endsWith('/entries')) return staged(actor, method, path, body)
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

let studios = 0
const EVENINGS = [{ days: [4, 5, 6], times: ['19:30'] }, { days: [6], times: ['14:30'] }]

async function planned() {
  const s = await season({ startsOn: '2027-01-04', endsOn: '2027-03-28' })
  const planId = await started(s.slug)
  const { spaceId } = await venue(`Slot Studio ${++studios}`)
  const version = async () => (await req(programmer, 'GET', `/api/programme-planning/plans/${planId}/slots`)).body.version as number
  return { seasonId: s.id, planId, spaceId, version }
}

describe('offered slots', () => {
  it('makes a slot from a pattern, counting its performances, and lists it to anyone who may see the plan', async () => {
    const { planId, spaceId, version } = await planned()
    const made = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { label: 'Week one', spaceId, firstDay: '2027-01-04', lastDay: '2027-01-10', pattern: EVENINGS, takes: 2, version: await version() })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const listed = await req(looker, 'GET', `/api/programme-planning/plans/${planId}/slots`)
    expect(listed.status).toBe(200)
    // Thursday, Friday and Saturday evenings and the Saturday matinee.
    expect(listed.body.slots).toEqual([expect.objectContaining({ id: made.body.slotId, label: 'Week one', spaceId, venue: expect.stringContaining('Slot Studio'), takes: 2, taken: 0, performances: 4 })])
    expect((await req(looker, 'POST', `/api/programme-planning/plans/${planId}/slots`, { label: 'Nope', spaceId, firstDay: '2027-01-04', lastDay: '2027-01-10', pattern: EVENINGS, version: await version() })).status).toBe(403)
  })

  it('refuses a taken label, days outside the board and a space not in use', async () => {
    const { planId, spaceId, version } = await planned()
    const base = { spaceId, firstDay: '2027-01-11', lastDay: '2027-01-17', pattern: EVENINGS }
    expect((await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { ...base, label: 'Week two', version: await version() })).status).toBe(200)
    const twice = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { ...base, label: 'week TWO', version: await version() })
    expect(twice.body.code).toBe('programme-planning.slot.label-taken')
    const outside = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { ...base, label: 'Too late', lastDay: '2027-04-30', version: await version() })
    expect(outside.body.code).toBe('programme-planning.slot.dates')
    await rows('UPDATE core_spaces SET performable = 0 WHERE id = ?', spaceId)
    const unsuitable = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { ...base, label: 'Week three', version: await version() })
    expect(unsuitable.body.code).toBe('programme-planning.slot.space')
    const stale = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { ...base, label: 'Week four', version: (await version()) - 1 })
    expect(stale.body.code).toBe('programme-planning.plan.changed')
  })

  it('edits and deletes a slot, but keeps its times while a show is placed in it', async () => {
    const { seasonId, planId, spaceId, version } = await planned()
    const slotId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { label: 'Week five', spaceId, firstDay: '2027-02-01', lastDay: '2027-02-07', pattern: EVENINGS, version: await version() })).body.slotId as string
    const renamed = await req(programmer, 'PATCH', `/api/programme-planning/plans/${planId}/slots/${slotId}`, { label: 'Half term', takes: 3, version: await version() })
    expect(renamed.status, JSON.stringify(renamed.body)).toBe(200)
    expect((await req(looker, 'GET', `/api/programme-planning/plans/${planId}/slots`)).body.slots[0]).toEqual(expect.objectContaining({ label: 'Half term', takes: 3 }))

    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'In the slot', kind: 'visiting' })).body.entryId as string
    const performanceId = newId('perf')
    const prod = await production(seasonId, { title: 'In the slot' })
    const place = (await rows<{ venue_id: string }>('SELECT venue_id FROM core_spaces WHERE id = ?', spaceId))[0]!
    await env.DB.prepare('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, ends_at, operating_day, state, created_at) VALUES (?, ?, ?, ?, ?, ?, \'2027-02-04\', \'draft\', 0)').bind(performanceId, prod, place.venue_id, spaceId, Date.UTC(2027, 1, 4, 19, 30), Date.UTC(2027, 1, 4, 21)).run()
    await env.DB.prepare('INSERT INTO programme_planning_placements (performance_id, entry_id, offered_slot_id, created_at, updated_at) VALUES (?, ?, ?, 0, 0)').bind(performanceId, entryId, slotId).run()

    const moved = await req(programmer, 'PATCH', `/api/programme-planning/plans/${planId}/slots/${slotId}`, { lastDay: '2027-02-14', version: await version() })
    expect(moved.body.code).toBe('programme-planning.slot.in-use')
    const shrunk = await req(programmer, 'PATCH', `/api/programme-planning/plans/${planId}/slots/${slotId}`, { takes: 1, version: await version() })
    expect(shrunk.status, JSON.stringify(shrunk.body)).toBe(200)
    expect((await req(programmer, 'DELETE', `/api/programme-planning/plans/${planId}/slots/${slotId}`, { version: await version() })).body.code).toBe('programme-planning.slot.in-use')

    await rows('DELETE FROM programme_planning_placements WHERE performance_id = ?', performanceId)
    expect((await req(programmer, 'DELETE', `/api/programme-planning/plans/${planId}/slots/${slotId}`, { version: await version() })).body).toEqual({ removed: true })
    expect((await req(looker, 'GET', `/api/programme-planning/plans/${planId}/slots`)).body.slots).toEqual([])
  })
})
