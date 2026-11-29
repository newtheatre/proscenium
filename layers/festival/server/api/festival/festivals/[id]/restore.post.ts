// FS-5: an archived festival announced again, while its season is not archived.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { festivalFor } from '../../../../festivals'
import { emptyInput } from '../../../../inputs'
import { restore } from '../../../../states'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: emptyInput }, async (event, { actor, unit }) => {
  await restore(unit, await festivalFor(actor, getRouterParam(event, 'id'), 'festival.festival.manage'))
  return { done: true }
})
