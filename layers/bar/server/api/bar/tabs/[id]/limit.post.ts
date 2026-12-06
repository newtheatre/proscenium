// Raises a floating bar tab's limit (BAR-26), under the write-off ability.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { limitInput, raiseLimit } from '../../../../tab-records'

export default defineRoute({ ability: 'bar.tab.write-off', rateLimit: 'write', input: limitInput }, async (event, { unit, actor, input }) => {
  await raiseLimit(unit, actor, getRouterParam(event, 'id', { decode: true })!, input)
  return { ok: true }
})
