// Screen 5's collection filter: the collections an entry of this plan could be in, the season's and those of no season.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../plans'
import { collectionChoices } from '../../../../entry'

export default defineRoute({
  ability: 'programme-planning.entry.view',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record }) => {
  return { collections: await collectionChoices((await requirePlan(record!.id)).seasonId) }
})
