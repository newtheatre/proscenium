// Changes a sponsorship, or moves it on by hand: agree, or withdraw with a reason (FR-30, part 3).
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { moveSponsorship, requireSponsorship, sponsorshipFields, updateSponsorship } from '../../../../sponsorships'
import { sponsorshipStep } from '../../../../sponsorship-step'

const change = z.union([sponsorshipFields, sponsorshipStep])

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: change,
}, async (_event, { input, record, unit }) => {
  const sponsorship = await requireSponsorship(record!.id)
  if ('step' in input) moveSponsorship(unit.view(), sponsorship, input)
  else await updateSponsorship(unit.view(), sponsorship, input)
  return { sponsorshipId: sponsorship.id }
})
