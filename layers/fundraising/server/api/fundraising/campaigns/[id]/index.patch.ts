// Changes a campaign, or moves it on: publish, close, reopen, archive or restore (FR-10).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { campaignFields, moveCampaign, requireCampaign, updateCampaign } from '../../../../campaigns'
import { campaignRecord, requireForProduction } from '../../../../campaign-access'

const change = z.union([campaignFields, z.object({ step: z.enum(['publish', 'close', 'reopen', 'archive', 'restore']) }).strict()])

export default defineRoute({ ability: 'fundraising.campaign.manage', record: campaignRecord, rateLimit: 'write', input: change }, async (event, { actor, input, unit }) => {
  const campaign = await requireCampaign(getRouterParam(event, 'id', { decode: true })!)
  if ('step' in input) moveCampaign(unit.view(), campaign, input.step)
  else {
    // Moving it to another show needs the ability there too.
    if (input.productionId !== campaign.productionId) await requireForProduction(actor, input.productionId)
    await updateCampaign(unit.view(), campaign, input)
  }
  return { campaignId: campaign.id }
})
