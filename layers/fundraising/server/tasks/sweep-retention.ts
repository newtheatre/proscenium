// Daily: anonymises kept Gift Aid declarations, and finished sponsorships' contacts, once their retentions have passed (E2).
import { defineTask } from '#kit'
import { sweepDeclarations } from '../gift-aid-erasure'
import { sweepSponsorships } from '../sponsorship-terms'

export default defineTask(async (unit) => {
  await sweepDeclarations(unit)
  await sweepSponsorships(unit)
})
