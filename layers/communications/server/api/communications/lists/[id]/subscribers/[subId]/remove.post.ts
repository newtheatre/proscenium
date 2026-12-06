// COM-10: take one person off a list. Always allowed, and harmless to repeat.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeByStaff } from '../../../../../../subscribers'

export default defineRoute({ ability: 'communications.subscriber.manage', record: e => ['communications.list', getRouterParam(e, 'id', { decode: true })], rateLimit: 'write', input: z.object({}).strict() }, async (event, { actor, unit }) => {
  await removeByStaff(unit.view(), actor, getRouterParam(event, 'id', { decode: true }) ?? '', getRouterParam(event, 'subId', { decode: true }) ?? '')
  return { removed: true }
})
