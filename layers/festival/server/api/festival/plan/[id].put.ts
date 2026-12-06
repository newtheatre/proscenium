// The star (PL-1, PL-4): adds a performance to my plan.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { emptyInput, performanceParam } from '../../../inputs'
import { star } from '../../../plan'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: emptyInput }, async (event, { actor, unit }) => {
  await star(unit, actor, performanceParam(getRouterParam(event, 'id', { decode: true })))
  return { starred: true }
})
