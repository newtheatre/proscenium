// Screen 5: a plan's entries as a list, narrowed to the plan and filtered by state, kind, source and
// placed against wanted; someone who may not view entries gets nothing.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, rows, server } from '../../../../tests/integration/helpers'
import listGet from '../../server/api/programme-planning/plans/[id]/entries/list.get'
import { looker, programmer, req, season, started } from './stage'

const app = server({ 'GET /api/programme-planning/plans/:id/entries/list': listGet })
async function list(actor: Actor, planId: string, query = '') {
  const response = await call(app, 'GET', `/api/programme-planning/plans/${planId}/entries/list${query}`, { actor, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}

describe('the entries list (screen 5)', () => {
  it('lists the plan\'s entries, filtered and sorted, and no other plan\'s', async () => {
    const planId = await started((await season()).slug)
    const other = await started((await season()).slug)
    const add = async (plan: string, title: string, kind = 'own', wanted = 1) => (await req(programmer, 'POST', `/api/programme-planning/plans/${plan}/entries`, { title, kind, performancesWanted: wanted })).body.entryId as string
    await add(planId, 'Twelfth Night', 'own', 2)
    const visiting = await add(planId, 'A Visiting Act', 'visiting')
    const declined = await add(planId, 'Not This Year')
    await add(other, 'Elsewhere')
    await rows('UPDATE programme_planning_entries SET state = \'declined\' WHERE id = ?', declined)

    expect((await list(looker, planId)).status).toBe(403)
    const open = await list(programmer, planId)
    expect(open.status, JSON.stringify(open.body)).toBe(200)
    expect(open.body.rows.map((r: any) => r.title)).toEqual(['A Visiting Act', 'Twelfth Night'])
    expect(open.body.rows[1]).toMatchObject({ state: 'candidate', kind: 'own', source: 'manual', wanted: 2, placed: 0 })
    expect((await list(programmer, planId, '?view=all')).body.total).toBe(3)
    expect((await list(programmer, planId, '?view=all&state=declined')).body.rows.map((r: any) => r.title)).toEqual(['Not This Year'])
    expect((await list(programmer, planId, '?kind=visiting')).body.rows.map((r: any) => r.id)).toEqual([visiting])
    expect((await list(programmer, planId, '?placed=full')).body.rows).toEqual([])
    expect((await list(programmer, planId, '?placed=short')).body.total).toBe(2)
  })
})
