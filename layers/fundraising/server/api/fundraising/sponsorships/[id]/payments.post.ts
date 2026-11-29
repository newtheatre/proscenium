// FR-32 without Invoices: records a sponsor's payment into the bank, never beyond the agreed amount.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireSponsorship } from '../../../../sponsorships'
import { recordSponsorshipPayment, sponsorshipPaymentFields } from '../../../../sponsorship-money'

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: sponsorshipPaymentFields,
}, async (_event, { actor, input, record, unit }) => {
  await recordSponsorshipPayment(unit.view(), actor, await requireSponsorship(record!.id), input)
  return { sponsorshipId: record!.id }
})
