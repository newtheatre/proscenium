// Changes a benefit, or ticks it delivered or not (FR-31, S1).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireSponsorship } from '../../../../../sponsorships'
import { benefitFields, changeBenefit, deliverBenefit } from '../../../../../sponsorship-benefits'

const change = z.union([benefitFields, z.object({ delivered: z.boolean() }).strict()])

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: change,
}, async (event, { actor, input, record, unit }) => {
  const sponsorship = await requireSponsorship(record!.id)
  const benefitId = getRouterParam(event, 'benefitId', { decode: true })!
  if ('delivered' in input) deliverBenefit(unit.view(), actor, sponsorship, { benefitId, delivered: input.delivered })
  else await changeBenefit(unit.view(), sponsorship, benefitId, input)
  return { benefitId }
})
