// A new campaign, a draft until published (FR-10); one for a show needs the ability on that production (part 7).
import { defineRoute } from '#kit'
import { campaignFields, createCampaign } from '../../../campaigns'
import { requireForProduction } from '../../../campaign-access'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', idempotent: true, input: campaignFields }, async (_event, { actor, input, unit }) => {
  await requireForProduction(actor, input.productionId)
  return { campaignId: await createCampaign(unit.view(), actor, input) }
})
