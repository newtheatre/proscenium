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
import seasonGet from '../../server/api/programme-planning/plans/[id]/season.get'
import slotPlace from '../../server/api/programme-planning/plans/[id]/slots/[slot]/place.post'
import slotPencil from '../../server/api/programme-planning/plans/[id]/slots/[slot]/pencil.post'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import { looker, production, programmer, req as staged, season, started, venue } from './stage'

const app = server({
  'GET /api/programme-planning/plans/:id/slots': slotsGet,
  'POST /api/programme-planning/plans/:id/slots': slotsPost,
  'PATCH /api/programme-planning/plans/:id/slots/:slot': slotPatch,
  'DELETE /api/programme-planning/plans/:id/slots/:slot': slotDelete,
  'POST /api/programme-planning/plans/:id/slots/:slot/place': slotPlace,
  'POST /api/programme-planning/plans/:id/slots/:slot/pencil': slotPencil,
  'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost,
  'GET /api/programme-planning/plans/:id/season': seasonGet,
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

  it('places an accepted entry in a slot, one draft for each time up to what it wants, until the slot is full (P4)', async () => {
    const { seasonId, planId, spaceId, version } = await planned()
    const slotId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { label: 'Week six', spaceId, firstDay: '2027-02-08', lastDay: '2027-02-14', pattern: EVENINGS, version: await version() })).body.slotId as string
    const accepted = async (title: string, wanted: number) => {
      const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title, kind: 'visiting', minutes: 90, performancesWanted: wanted })).body.entryId as string
      await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ? WHERE id = ?', await production(seasonId, { title, minutes: 90 }), entryId)
      return entryId
    }
    const into = async (entryId: string) => req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots/${slotId}/place`, { entryId, version: await version() })

    const first = await accepted('Three nights', 3)
    const placed = await into(first)
    expect(placed.status, JSON.stringify(placed.body)).toBe(200)
    expect(placed.body.performanceIds).toHaveLength(3)
    const made = await rows<{ starts_at: number, ends_at: number, state: string, space_id: string }>(`SELECT p.starts_at, p.ends_at, p.state, p.space_id FROM programme_planning_placements pl JOIN core_performances p ON p.id = pl.performance_id
      WHERE pl.entry_id = ? AND pl.offered_slot_id = ? ORDER BY p.starts_at`, first, slotId)
    // February is winter time: Thursday 11, Friday 12 and Saturday 13 at 14:30, the first three of the slot's four times.
    expect(made.map(m => m.starts_at)).toEqual([Date.UTC(2027, 1, 11, 19, 30), Date.UTC(2027, 1, 12, 19, 30), Date.UTC(2027, 1, 13, 14, 30)])
    expect(made.every(m => m.state === 'draft' && m.space_id === spaceId && m.ends_at - m.starts_at === 5_400_000)).toBe(true)
    expect((await into(first)).body.code).toBe('programme-planning.slot.already')

    const second = await accepted('Turned away', 1)
    expect((await into(second)).body.code).toBe('programme-planning.slot.full')
    const candidate = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Undecided', kind: 'visiting', minutes: 60 })).body.entryId as string
    expect((await into(candidate)).body.code).toBe('programme-planning.placement.not-accepted')
    expect((await req(looker, 'GET', `/api/programme-planning/plans/${planId}/slots`)).body.slots[0]).toEqual(expect.objectContaining({ taken: 1, takes: 1 }))

    // Screen 4: the Season view counts each day's performances in the space and the minutes they fill.
    const view = await req(looker, 'GET', `/api/programme-planning/plans/${planId}/season`)
    expect(view.status, JSON.stringify(view.body)).toBe(200)
    expect(view.body.days[0]).toBe('2027-01-04')
    expect(view.body.days.at(-1)).toBe('2027-03-28')
    expect(view.body.cells.filter((c: { spaceId: string }) => c.spaceId === spaceId)).toEqual(expect.arrayContaining([{ spaceId, day: '2027-02-11', count: 1, minutes: 90 }, { spaceId, day: '2027-02-13', count: 1, minutes: 90 }]))
  })

  it('places a drop-in once on each of the slot\'s days, for the day\'s opening hours (PP-19)', async () => {
    const { seasonId, planId, spaceId, version } = await planned()
    const slotId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { label: 'Exhibition week', spaceId, firstDay: '2027-02-08', lastDay: '2027-02-14', pattern: EVENINGS, version: await version() })).body.slotId as string
    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Open studio', kind: 'visiting', shape: 'drop-in', performancesWanted: 5 })).body.entryId as string
    await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ? WHERE id = ?', await production(seasonId, { title: 'Open studio' }), entryId)
    const placed = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots/${slotId}/place`, { entryId, version: await version() })
    expect(placed.status, JSON.stringify(placed.body)).toBe(200)
    const made = await rows<{ operating_day: string, shape: string, starts_at: number, ends_at: number }>(`SELECT p.operating_day, p.shape, p.starts_at, p.ends_at FROM programme_planning_placements pl
      JOIN core_performances p ON p.id = pl.performance_id WHERE pl.entry_id = ? ORDER BY p.starts_at`, entryId)
    // Thursday, Friday and Saturday, Saturday's two times making one day.
    expect(made.map(m => [m.operating_day, m.shape])).toEqual([['2027-02-11', 'drop-in'], ['2027-02-12', 'drop-in'], ['2027-02-13', 'drop-in']])
    expect(new Set(made.map(m => m.ends_at - m.starts_at)).size).toBe(1)
  })

  it('pencils a candidate at the slot\'s times up to what it wants, and places those pencils in the slot when it is accepted (P1, P4, E4)', async () => {
    const { planId, spaceId, version } = await planned()
    const slotId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots`, { label: 'Pencil week', spaceId, firstDay: '2027-02-08', lastDay: '2027-02-14', pattern: EVENINGS, version: await version() })).body.slotId as string
    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Maybe musical', kind: 'own', minutes: 120, performancesWanted: 2 })).body.entryId as string
    const pencilled = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots/${slotId}/pencil`, { entryId, version: await version() })
    expect(pencilled.status, JSON.stringify(pencilled.body)).toBe(200)
    expect(await rows('SELECT starts_at, offered_slot_id, option FROM programme_planning_pencils WHERE entry_id = ? ORDER BY starts_at', entryId))
      .toEqual([{ starts_at: Date.UTC(2027, 1, 11, 19, 30), offered_slot_id: slotId, option: 1 }, { starts_at: Date.UTC(2027, 1, 12, 19, 30), offered_slot_id: slotId, option: 1 }])
    expect((await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots/${slotId}/pencil`, { entryId, version: await version() })).body.code).toBe('programme-planning.pencil.enough')
    expect((await req(looker, 'GET', `/api/programme-planning/plans/${planId}/slots`)).body.slots[0]).toEqual(expect.objectContaining({ taken: 0 }))

    expect((await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries/${entryId}/accept`, { version: await version() })).status).toBe(200)
    expect(await rows('SELECT offered_slot_id FROM programme_planning_placements WHERE entry_id = ?', entryId)).toEqual([{ offered_slot_id: slotId }, { offered_slot_id: slotId }])
    expect((await req(looker, 'GET', `/api/programme-planning/plans/${planId}/slots`)).body.slots[0]).toEqual(expect.objectContaining({ taken: 1 }))
    expect((await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/slots/${slotId}/pencil`, { entryId, version: await version() })).body.code).toBe('programme-planning.pencil.not-candidate')
  })
})
