// Screen 5: a plan's entries as a list, narrowed to the plan and filtered by state, kind, source,
// placed against wanted, warnings and collection; someone who may not view entries gets nothing.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, rows, server } from '../../../../tests/integration/helpers'
import listGet from '../../server/api/programme-planning/plans/[id]/entries/list.get'
import collectionsGet from '../../server/api/programme-planning/plans/[id]/collections.get'
import placementsPost from '../../server/api/programme-planning/plans/[id]/placements.post'
import { looker, production, programmer, req, season, started, venue } from './stage'

const app = server({
  'GET /api/programme-planning/plans/:id/entries/list': listGet,
  'GET /api/programme-planning/plans/:id/collections': collectionsGet,
  'POST /api/programme-planning/plans/:id/placements': placementsPost,
})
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
  it('filters by warnings worked out from the board, and by collection directly or through the production', async () => {
    const s = await season()
    const planId = await started(s.slug)
    const { spaceId } = await venue('Filter hall')
    const accepted = async (title: string) => {
      const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title, kind: 'own', minutes: 120 })).body.entryId as string
      const productionId = await production(s.id, { title, minutes: 120 })
      await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ? WHERE id = ?', productionId, entryId)
      return { entryId, productionId }
    }
    const version = async () => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
    const place = async (entryId: string) => expect((await call(app, 'POST', `/api/programme-planning/plans/${planId}/placements`, { actor: programmer, body: { entryId, spaceId, startsAt: Date.UTC(2027, 1, 3, 19), version: await version() }, headers: { 'idempotency-key': newId('req') } })).status).toBe(200)
    const first = await accepted('Clashing One')
    const second = await accepted('Clashing Two')
    const calm = await accepted('Calm Show')
    await place(first.entryId)
    await place(second.entryId)
    const titles = async (query: string) => (await list(programmer, planId, query)).body.rows.map((r: any) => r.title)
    expect(await titles('?warnings=yes')).toEqual(['Clashing One', 'Clashing Two'])
    expect(await titles('?warnings=no')).toEqual(['Calm Show'])

    const tour = newId('cln')
    await rows('INSERT INTO core_collections (id, slug, name, colour, season_id, state, sort, created_at) VALUES (?, ?, ?, \'#336699\', ?, \'published\', 0, 0)', tour, `tour-${tour}`, `Tour ${tour}`, s.id)
    await rows('INSERT INTO core_collection_productions (collection_id, production_id, sort) VALUES (?, ?, 0)', tour, calm.productionId)
    await rows('UPDATE programme_planning_entries SET collection_ids = json_array(?) WHERE id = ?', tour, first.entryId)
    expect(await titles(`?collection=${tour}`)).toEqual(['Calm Show', 'Clashing One'])
    const options = await call(app, 'GET', `/api/programme-planning/plans/${planId}/collections`, { actor: programmer })
    expect((await options.json() as any).collections).toContainEqual({ value: tour, label: `Tour ${tour}` })
  })
})
