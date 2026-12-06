// Adds a benefit the sponsorship owes the sponsor (FR-31, S1).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireSponsorship } from '../../../../../sponsorships'
import { addBenefit, benefitFields } from '../../../../../sponsorship-benefits'

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: benefitFields,
}, async (_event, { input, record, unit }) => ({ benefitId: await addBenefit(unit.view(), await requireSponsorship(record!.id), input) }))
