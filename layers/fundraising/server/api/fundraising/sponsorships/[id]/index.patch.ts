// Changes a sponsorship, or moves it on by hand: agree or withdraw (FR-30, part 3).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { moveSponsorship, requireSponsorship, sponsorshipFields, updateSponsorship } from '../../../../sponsorships'

const change = z.union([sponsorshipFields, z.object({ step: z.enum(['agree', 'withdraw']) }).strict()])

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: change,
}, async (_event, { input, record, unit }) => {
  const sponsorship = await requireSponsorship(record!.id)
  if ('step' in input) moveSponsorship(unit.view(), sponsorship, input.step)
  else await updateSponsorship(unit.view(), sponsorship, input)
  return { sponsorshipId: sponsorship.id }
})
