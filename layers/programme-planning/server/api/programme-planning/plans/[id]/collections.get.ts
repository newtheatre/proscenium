// Screen 5's collection filter: the collections an entry of this plan could be in, the season's and those of no season.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { listCollections } from '#modules/core'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.entry.view',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const plan = await requirePlan(record!.id)
  const found = await listCollections()
  return { collections: found.filter(c => c.state !== 'archived' && (!c.seasonId || c.seasonId === plan.seasonId)).map(c => ({ value: c.id, label: c.name })) }
})
