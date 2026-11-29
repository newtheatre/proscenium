// Daily: anonymises kept Gift Aid declarations, and the contacts of finished sponsorships and grant
// applications, once their retentions have passed (E2).
import { defineTask } from '#kit'
import { sweepDeclarations } from '../gift-aid-erasure'
import { sweepSponsorships } from '../sponsorship-terms'
import { sweepGrants } from '../grant-reports'

export default defineTask(async (unit) => {
  await sweepDeclarations(unit)
  await sweepSponsorships(unit)
  await sweepGrants(unit)
})
