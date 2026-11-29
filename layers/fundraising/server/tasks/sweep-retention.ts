// Daily: anonymises kept Gift Aid declarations, and the contacts of finished sponsorships and grant
// applications, once their retentions have passed (E2), and removes scans of forms never entered (FR-24).
import { defineTask } from '#kit'
import { sweepDeclarations } from '../gift-aid-erasure'
import { sweepSponsorships } from '../sponsorship-terms'
import { sweepGrants } from '../grant-reports'
import { sweepUnusedScans } from '../declaration-scans'

export default defineTask(async (unit) => {
  await sweepDeclarations(unit)
  await sweepSponsorships(unit)
  await sweepGrants(unit)
  sweepUnusedScans(unit)
})
