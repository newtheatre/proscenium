// A plan's entries, accepted first; `inTray` marks those with fewer placements than they want (W9).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { entriesOf } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.entry.view',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => ({ entries: await entriesOf(record!.id) }))
