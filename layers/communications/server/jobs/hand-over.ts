// One tranche of a campaign handed to core as one set (part 3, step 3).
import { defineJob } from '#kit'
import { handOver } from '../engine'

export default defineJob<{ campaignId: string, tranche: number }>(async (payload, unit) => {
  await handOver(unit, payload)
})
