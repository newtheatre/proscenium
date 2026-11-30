// PP-18, rule P5 and test I-12: an accepted entry put into another performance's line-up makes a core
// line-up item and a placement row on the host; taking it out, removing the host or withdrawing the act removes both.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, rows, server } from '../../../../tests/integration/helpers'
import placementsPost from '../../server/api/programme-planning/plans/[id]/placements.post'
import placementDelete from '../../server/api/programme-planning/plans/[id]/placements/[performance].delete'
import lineUpsPost from '../../server/api/programme-planning/plans/[id]/line-ups.post'
import lineUpDelete from '../../server/api/programme-planning/plans/[id]/line-ups/[item].delete'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import { production, programmer, req as staged, season, started, venue } from './stage'

const app = server({
  'POST /api/programme-planning/plans/:id/placements': placementsPost,
  'DELETE /api/programme-planning/plans/:id/placements/:performance': placementDelete,
  'POST /api/programme-planning/plans/:id/line-ups': lineUpsPost,
  'DELETE /api/programme-planning/plans/:id/line-ups/:item': lineUpDelete,
  'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost,
})
async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  if (path.endsWith('/entries') || path.includes('/board')) return staged(actor, method, path, body)
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

const at = (day: number, hour: number) => Date.UTC(2027, 0, day, hour)
let halls = 0
const version = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version

/** A plan with a showcase placed on 14 January and an accepted act ready to join its line-up. */
async function staging() {
  const s = await season()
  const planId = await started(s.slug)
  const { spaceId } = await venue(`Showcase hall ${++halls}`)
  const accepted = async (title: string) => {
    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title, kind: 'event', minutes: 90 })).body.entryId as string
    await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ? WHERE id = ?', await production(s.id, { title, minutes: 90 }), entryId)
    return entryId
  }
  const showcase = await accepted('Dance Showcase')
  const placed = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/placements`, { entryId: showcase, spaceId, startsAt: at(14, 19), version: await version(planId) })
  expect(placed.status, JSON.stringify(placed.body)).toBe(200)
  return { s, planId, spaceId, host: placed.body.performanceId as string, act: await accepted('Tap Trio'), accepted }
}
const join = async (planId: string, entryId: string, performanceId: string) =>
  req(programmer, 'POST', `/api/programme-planning/plans/${planId}/line-ups`, { entryId, performanceId, version: await version(planId) })
const itemsOf = (host: string) => rows<{ id: string, name: string }>('SELECT id, name FROM core_performance_line_ups WHERE performance_id = ? ORDER BY sort', host)
const lineUpRows = (entryId: string) => rows<{ performance_id: string }>('SELECT performance_id FROM programme_planning_placements WHERE entry_id = ? AND line_up_item_id IS NOT NULL', entryId)

describe('line-ups', () => {
  it('adds an accepted act to a host\'s line-up, shows it on the board and takes both out together', async () => {
    const { planId, spaceId, host, act } = await staging()
    const joined = await join(planId, act, host)
    expect(joined.status, JSON.stringify(joined.body)).toBe(200)
    expect(await itemsOf(host)).toEqual([{ id: joined.body.itemId, name: 'Tap Trio' }])
    expect(await lineUpRows(act)).toEqual([{ performance_id: host }])

    const board = await req(programmer, 'GET', `/api/programme-planning/plans/${planId}/board?day=2027-01-14`)
    const item = board.body.occupancy.find((o: any) => o.spaceId === spaceId).items.find((i: any) => i.record.id === host)
    expect(item.placement.title).toBe('Dance Showcase')
    expect(item.lineUp).toEqual([{ itemId: joined.body.itemId, entryId: act, title: 'Tap Trio', pencil: false }])

    const out = await req(programmer, 'DELETE', `/api/programme-planning/plans/${planId}/line-ups/${joined.body.itemId}`, { version: await version(planId) })
    expect(out.status, JSON.stringify(out.body)).toBe(200)
    expect(await itemsOf(host)).toEqual([])
    expect(await lineUpRows(act)).toEqual([])
  })

  it('refuses a declined entry, a performance of another season and the act\'s own performance', async () => {
    const { planId, host } = await staging()
    const declined = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'No thanks', kind: 'event' })).body.entryId as string
    await rows('UPDATE programme_planning_entries SET state = \'declined\' WHERE id = ?', declined)
    expect((await join(planId, declined, host)).body.code).toBe('programme-planning.placement.not-accepted')
    const showcase = (await rows<{ entry_id: string }>('SELECT entry_id FROM programme_planning_placements WHERE performance_id = ?', host))[0]!.entry_id
    expect((await join(planId, showcase, host)).body.code).toBe('programme-planning.line-up.own')
    const elsewhere = await season()
    await rows('UPDATE core_productions SET season_id = ? WHERE id = (SELECT production_id FROM core_performances WHERE id = ?)', elsewhere.id, host)
    const other = await staging()
    expect((await join(other.planId, other.act, host)).status).toBe(404)
  })

  it('takes the acts out when the host is removed, and an act withdrawn leaves the line-up', async () => {
    const { planId, host, act, accepted } = await staging()
    expect((await join(planId, act, host)).status).toBe(200)
    const second = await accepted('Ballet Duo')
    expect((await join(planId, second, host)).status).toBe(200)
    expect((await itemsOf(host)).map(i => i.name)).toEqual(['Tap Trio', 'Ballet Duo'])

    expect((await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries/${second}/withdraw`, { version: await version(planId) })).status).toBe(200)
    expect((await itemsOf(host)).map(i => i.name)).toEqual(['Tap Trio'])
    expect(await lineUpRows(second)).toEqual([])

    const removed = await req(programmer, 'DELETE', `/api/programme-planning/plans/${planId}/placements/${host}`, { version: await version(planId) })
    expect(removed.status, JSON.stringify(removed.body)).toBe(200)
    expect(await lineUpRows(act)).toEqual([])
    expect(await rows('SELECT id FROM core_performance_line_ups WHERE performance_id = ?', host)).toEqual([])
  })

  it('pencils a candidate into a line-up without taking the space, and accepting it makes the act', async () => {
    const { planId, spaceId, host } = await staging()
    const candidate = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Open Mic', kind: 'event' })).body.entryId as string
    const pencilled = await join(planId, candidate, host)
    expect(pencilled.status, JSON.stringify(pencilled.body)).toBe(200)
    const pencilId = pencilled.body.pencilId as string
    expect(await itemsOf(host)).toEqual([])
    expect((await join(planId, candidate, host)).body.code).toBe('programme-planning.line-up.pencilled')

    const board = await req(programmer, 'GET', `/api/programme-planning/plans/${planId}/board?day=2027-01-14`)
    const items = board.body.occupancy.find((o: any) => o.spaceId === spaceId).items
    expect(items.find((i: any) => i.record.id === host).lineUp).toEqual([{ itemId: pencilId, entryId: candidate, title: 'Open Mic', pencil: true }])
    expect(items.some((i: any) => i.record.id === pencilId)).toBe(false)

    const accepted = await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries/${candidate}/accept`, { version: await version(planId) })
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200)
    expect((await itemsOf(host)).map(i => i.name)).toEqual(['Open Mic'])
    expect(await lineUpRows(candidate)).toEqual([{ performance_id: host }])
    expect(await rows('SELECT id FROM programme_planning_pencils WHERE entry_id = ?', candidate)).toEqual([])
  })

  it('rubs out a line-up pencil when its host is removed', async () => {
    const { planId, host } = await staging()
    const candidate = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Poetry Slam', kind: 'event' })).body.entryId as string
    expect((await join(planId, candidate, host)).status).toBe(200)
    const removed = await req(programmer, 'DELETE', `/api/programme-planning/plans/${planId}/placements/${host}`, { version: await version(planId) })
    expect(removed.status, JSON.stringify(removed.body)).toBe(200)
    expect(await rows('SELECT id FROM programme_planning_pencils WHERE entry_id = ?', candidate)).toEqual([])
  })
})
