// PP-12, rules P1, P2 and E4 to E7: a candidate pencilled for its running time, moved and rubbed out
// against the board's version; Spaces and core see it as yielding; accepting makes its first options drafts.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, inContext, rows, server } from '../../../../tests/integration/helpers'
import pencilsPost from '../../server/api/programme-planning/plans/[id]/pencils.post'
import pencilPatch from '../../server/api/programme-planning/plans/[id]/pencils/[pencil].patch'
import pencilDelete from '../../server/api/programme-planning/plans/[id]/pencils/[pencil].delete'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import boardGet from '../../server/api/programme-planning/plans/[id]/board.get'
import { programmer, req, season, started, venue } from './stage'
import { occupancy } from '../../../occupancy/server/services'

const app = server({
  'POST /api/programme-planning/plans/:id/pencils': pencilsPost,
  'PATCH /api/programme-planning/plans/:id/pencils/:pencil': pencilPatch,
  'DELETE /api/programme-planning/plans/:id/pencils/:pencil': pencilDelete,
  'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost,
  'GET /api/programme-planning/plans/:id/board': boardGet,
})

const HOUR = 3_600_000
// 19 January 2027 is in winter, so London is on UTC.
const JAN_19 = Date.UTC(2027, 0, 19)

async function ask<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const version = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version

describe('pencils (PP-12, P1, P2, E4 to E7)', () => {
  it('pencils a candidate for its running time, moves it, shows it on the board, and rubs it out', async () => {
    const s = await season()
    const planId = await started(s.slug)
    const base = `/api/programme-planning/plans/${planId}`
    const hall = await venue('Pencil hall')
    const entryId = (await req(programmer, 'POST', `${base}/entries`, { title: 'Maybe Musical', kind: 'visiting', minutes: 100 })).body.entryId
    const made = await ask(programmer, 'POST', `${base}/pencils`, { entryId, spaceId: hall.spaceId, startsAt: JAN_19 + 19 * HOUR, version: await version(planId) })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const pencilId = made.body.pencilId
    expect(await rows('SELECT space_id, starts_at, ends_at, option FROM programme_planning_pencils WHERE id = ?', pencilId)).toEqual([{ space_id: hall.spaceId, starts_at: JAN_19 + 19 * HOUR, ends_at: JAN_19 + 19 * HOUR + 100 * 60_000, option: 1 }])

    const stale = await ask(programmer, 'PATCH', `${base}/pencils/${pencilId}`, { spaceId: hall.spaceId, startsAt: JAN_19 + 14 * HOUR, version: 0 })
    expect(stale.body.code).toBe('programme-planning.plan.changed')
    expect((await ask(programmer, 'PATCH', `${base}/pencils/${pencilId}`, { spaceId: hall.spaceId, startsAt: JAN_19 + 14 * HOUR, version: await version(planId) })).status).toBe(200)
    expect(await rows('SELECT starts_at, ends_at FROM programme_planning_pencils WHERE id = ?', pencilId)).toEqual([{ starts_at: JAN_19 + 14 * HOUR, ends_at: JAN_19 + 14 * HOUR + 100 * 60_000 }])

    const board = await ask(programmer, 'GET', `${base}/board?day=2027-01-19`)
    const items = board.body.occupancy.find((o: { spaceId: string }) => o.spaceId === hall.spaceId).items
    expect(items).toEqual([expect.objectContaining({ kind: 'pencil', yields: true, pencil: { entryId, title: 'Maybe Musical', option: 1, warnings: [] }, placement: null })])
    const seen = await inContext(() => occupancy({ spaceIds: [hall.spaceId], from: JAN_19, to: JAN_19 + 24 * HOUR }, null))
    expect(seen[0]!.items.map(i => [i.kind, i.yields, i.label])).toEqual([['pencil', true, null]])

    expect((await ask(programmer, 'DELETE', `${base}/pencils/${pencilId}`, { version: await version(planId) })).status).toBe(200)
    expect(await rows('SELECT id FROM programme_planning_pencils WHERE id = ?', pencilId)).toEqual([])
  })

  it('turns first-option pencils into drafts on accept, drops the rest, and declining rubs out every pencil', async () => {
    const s = await season()
    const planId = await started(s.slug)
    const base = `/api/programme-planning/plans/${planId}`
    const hall = await venue('Pencil studio')
    const add = async (title: string) => (await req(programmer, 'POST', `${base}/entries`, { title, kind: 'own', minutes: 60 })).body.entryId as string
    const pencil = async (entryId: string, startsAt: number, option = 1) => {
      const res = await ask(programmer, 'POST', `${base}/pencils`, { entryId, spaceId: hall.spaceId, startsAt, option, version: await version(planId) })
      expect(res.status, JSON.stringify(res.body)).toBe(200)
    }
    const yes = await add('Spring Revue')
    await pencil(yes, JAN_19 + 18 * HOUR)
    await pencil(yes, JAN_19 + 24 * HOUR + 18 * HOUR)
    await pencil(yes, JAN_19 + 48 * HOUR + 18 * HOUR, 2)
    const accepted = await ask(programmer, 'POST', `${base}/entries/${yes}/accept`, { version: await version(planId) })
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200)
    expect(await rows('SELECT p.state, p.starts_at, p.production_id FROM programme_planning_placements pl JOIN core_performances p ON p.id = pl.performance_id WHERE pl.entry_id = ? ORDER BY p.starts_at', yes)).toEqual([
      { state: 'draft', starts_at: JAN_19 + 18 * HOUR, production_id: accepted.body.productionId },
      { state: 'draft', starts_at: JAN_19 + 42 * HOUR, production_id: accepted.body.productionId },
    ])
    expect(await rows('SELECT id FROM programme_planning_pencils WHERE entry_id = ?', yes)).toEqual([])
    expect((await ask(programmer, 'POST', `${base}/pencils`, { entryId: yes, spaceId: hall.spaceId, startsAt: JAN_19, version: await version(planId) })).body.code).toBe('programme-planning.pencil.not-candidate')

    const no = await add('Winter Revue')
    await pencil(no, JAN_19 + 12 * HOUR)
    expect((await ask(programmer, 'POST', `${base}/entries/${no}/decline`, { version: await version(planId) })).status).toBe(200)
    expect(await rows('SELECT id FROM programme_planning_pencils WHERE entry_id = ?', no)).toEqual([])
  })
})
