// Removes a benefit not yet delivered (FR-31).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireSponsorship } from '../../../../../sponsorships'
import { removeBenefit } from '../../../../../sponsorship-benefits'

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  removeBenefit(unit.view(), await requireSponsorship(record!.id), getRouterParam(event, 'benefitId', { decode: true })!)
  return { removed: true }
})
