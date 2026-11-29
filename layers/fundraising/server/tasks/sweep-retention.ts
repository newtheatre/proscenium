// Daily: anonymises kept Gift Aid declarations, donors' details on gifts, and the contacts of finished
// sponsorships and grant applications, once their retentions have passed (E1, E2), and removes scans of
// forms never entered (FR-24).
import { defineTask } from '#kit'
import { sweepDeclarations } from '../gift-aid-erasure'
import { sweepSponsorships } from '../sponsorship-terms'
import { sweepGrants } from '../grant-reports'
import { sweepUnusedScans } from '../declaration-scans'
import { sweepDonations } from '../donation-retention'

export default defineTask(async (unit) => {
  await sweepDeclarations(unit)
  await sweepDonations(unit)
  await sweepSponsorships(unit)
  await sweepGrants(unit)
  sweepUnusedScans(unit)
})
