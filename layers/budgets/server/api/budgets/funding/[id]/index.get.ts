// One funding award, for a contact of its company (BC-39), with the claims made against it; the
// contact opens only their own.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { myView, requireMyAward } from '../../../../awards-mine'
import { claimsOf } from '../../../../award-claims'
import { isClaimant } from '../../../../claims'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => {
  const award = await requireMyAward(actor, getRouterParam(event, 'id', { decode: true }))
  const claims = []
  for (const { claimantId, ...claim } of await claimsOf(award.id)) claims.push({ ...claim, mine: await isClaimant({ claimantId }, actor) })
  return { award: myView(award), claims }
})
