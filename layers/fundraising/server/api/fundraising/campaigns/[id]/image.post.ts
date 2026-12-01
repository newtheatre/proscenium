// P2: puts an uploaded, checked and described image to use on a campaign.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireCampaign } from '../../../../campaigns'
import { campaignRecord } from '../../../../campaign-access'
import { useImage } from '../../../../campaign-image'

export default defineRoute({
  ability: 'fundraising.campaign.manage',
  record: campaignRecord,
  rateLimit: 'write',
  input: z.object({ fileId: z.string().min(1) }).strict(),
}, async (_event, { input, record, unit }) => {
  await useImage(unit.view(), await requireCampaign(record!.id), input.fileId)
  return { campaignId: record!.id }
})
