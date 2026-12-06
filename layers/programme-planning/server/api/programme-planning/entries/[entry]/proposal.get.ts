// Screen 6: the proposal behind an entry from the call, for those who may read the call's responses.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { proposalOf } from '../../../../proposal'

export default defineRoute({
  ability: 'programme-planning.entry.view',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry', { decode: true })],
  rateLimit: 'default',
}, (_event, { actor, record }) => proposalOf(actor, record!.id))
