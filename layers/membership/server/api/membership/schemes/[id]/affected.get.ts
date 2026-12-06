// How many people hold a scheme now and how many applications wait on it, for the confirmation
// before it is closed or archived (MEM-02).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { schemeAffected } from '../../../../scheme-affected'
import { requireScheme } from '../../../../schemes'

export default defineRoute({
  ability: 'membership.scheme.view',
  record: event => ['membership.scheme', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => schemeAffected((await requireScheme(record!.id)).id))
