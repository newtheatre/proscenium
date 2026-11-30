// S4: puts an uploaded, checked and described logo to use on a sponsorship (FR-33).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireSponsorship } from '../../../../sponsorships'
import { useLogo } from '../../../../sponsors'

export default defineRoute({
  ability: 'fundraising.sponsorship.manage',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ fileId: z.string().min(1) }).strict(),
}, async (_event, { input, record, unit }) => {
  await useLogo(unit.view(), await requireSponsorship(record!.id), input.fileId)
  return { sponsorshipId: record!.id }
})
