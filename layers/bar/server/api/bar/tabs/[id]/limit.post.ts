// Raises a floating bar tab's limit (BAR-26), under the write-off ability.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { limitInput, raiseLimit } from '../../../../tab-records'

export default defineRoute({ ability: 'bar.tab.write-off', rateLimit: 'write', input: limitInput }, async (event, { unit, actor, input }) => {
  await raiseLimit(unit, actor, getRouterParam(event, 'id')!, input)
  return { ok: true }
})
