// Renews a sponsorship: a new term, proposed, pointing back to this one (part 3).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { renewSponsorship, requireSponsorship } from '../../../../sponsorships'

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => ({ sponsorshipId: await renewSponsorship(unit.view(), await requireSponsorship(record!.id)) }))
