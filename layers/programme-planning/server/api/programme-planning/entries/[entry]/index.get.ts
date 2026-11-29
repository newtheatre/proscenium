// Screen 6: one entry, its windows, needs and placements.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { entryDetail } from '../../../../entry'

export default defineRoute({
  ability: 'programme-planning.entry.view',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry')],
  rateLimit: 'default',
}, (_event, { actor, record }) => entryDetail(actor, record!.id))
