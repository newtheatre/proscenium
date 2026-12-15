// One page of a campaign's snapshot (part 3, steps 1 and 2); the next page is its own job.
import { defineJob } from '#kit'
import { prepareCampaign } from '../engine'

export default defineJob<{ campaignId: string, cursor: string | null, seen: number }>(async (payload, unit) => {
  await prepareCampaign(unit, payload)
})
