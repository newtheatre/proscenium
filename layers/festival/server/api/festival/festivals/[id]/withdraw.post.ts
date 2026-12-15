// FS-3: back to draft, only before the first festival day begins.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { festivalFor } from '../../../../festivals'
import { emptyInput } from '../../../../inputs'
import { withdraw } from '../../../../states'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: emptyInput }, async (event, { actor, unit }) => {
  await withdraw(unit, await festivalFor(actor, getRouterParam(event, 'id'), 'festival.festival.manage'))
  return { done: true }
})
