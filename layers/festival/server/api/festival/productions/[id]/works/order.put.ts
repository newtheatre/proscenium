// C3's drag handle: the works in the order the curator set.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { worksOrderInput } from '../../../../../inputs'
import { orderWorks } from '../../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['core.production', getRouterParam(event, 'id')], rateLimit: 'write', input: worksOrderInput }, async (_event, { input, record, unit }) => {
  orderWorks(unit, record!.id, input.ids)
  return { ok: true }
})
