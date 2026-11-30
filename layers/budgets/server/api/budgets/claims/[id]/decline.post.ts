// Declines a claim with a note the claimant sees; nothing is posted (BC-23).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireClaim } from '../../../../claims'
import { decline } from '../../../../claim-decisions'
import { decisionNote } from '../../../../claim-input'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: decisionNote }, async (event, { input, unit, actor }) => {
  const claim = await requireClaim(getRouterParam(event, 'id', { decode: true }))
  await decline(unit, actor, claim, input)
  return { claimId: claim.id }
})
