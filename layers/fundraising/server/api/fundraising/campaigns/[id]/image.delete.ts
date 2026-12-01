// P2: takes a campaign's image off; Core keeps the file for a while in case it is wanted back.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireCampaign } from '../../../../campaigns'
import { campaignRecord } from '../../../../campaign-access'
import { removeImage } from '../../../../campaign-image'

export default defineRoute({
  ability: 'fundraising.campaign.manage',
  record: campaignRecord,
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => {
  await removeImage(unit.view(), await requireCampaign(record!.id))
  return { campaignId: record!.id }
})
