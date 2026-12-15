// A company contact starts a claim against an accepted award paid against receipts (BC-39). It opens as
// a draft on My account, where items and receipts are added and it is submitted.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireMyAward } from '../../../../awards-mine'
import { startAwardClaim } from '../../../../award-claims'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ title: z.string().trim().min(1).max(80) }).strict(), // not-policy: the column's bound
}, async (event, { actor, input, unit }) => {
  const award = await requireMyAward(actor, getRouterParam(event, 'id'))
  return { claimId: await startAwardClaim(unit, actor, award, input.title) }
})
