// C2's Opening, Wording and Visitors sections.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { festivalFor, saveDetails } from '../../../../festivals'
import { detailsInput } from '../../../../inputs'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: detailsInput }, async (event, { input, actor, unit }) => {
  saveDetails(unit, await festivalFor(actor, getRouterParam(event, 'id'), 'festival.festival.manage'), input)
  return { saved: true }
})
