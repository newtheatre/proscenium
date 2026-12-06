// The star again (PL-1): takes a performance out of my plan.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { emptyInput, performanceParam } from '../../../inputs'
import { unstar } from '../../../plan'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: emptyInput }, async (event, { actor, unit }) => {
  await unstar(unit, actor, performanceParam(getRouterParam(event, 'id', { decode: true })))
  return { starred: false }
})
