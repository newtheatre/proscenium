// A scheduled campaign that is due moves to preparing, once (part 3).
import { defineJob } from '#kit'
import { startCampaign } from '../engine'

export default defineJob<{ campaignId: string }>(async (payload, unit) => {
  await startCampaign(unit, payload.campaignId)
})
