// S4: takes a sponsorship's logo off its public acknowledgement (FR-33).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireSponsorship } from '../../../../sponsorships'
import { removeLogo } from '../../../../sponsors'

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => {
  await removeLogo(unit.view(), await requireSponsorship(record!.id))
  return { sponsorshipId: record!.id }
})
