// Every five minutes: finish, re-queue a dead tranche and copy final counts (part 3, step 5).
import { defineTask } from '#kit'
import { sweepCampaigns } from '../engine'

export default defineTask(async (unit) => {
  await sweepCampaigns(unit)
})
