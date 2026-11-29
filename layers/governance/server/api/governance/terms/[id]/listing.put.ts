// GV-06 (T8): whether a term's holder is named publicly. The holder sets it; staff who manage terms
// record the holder's word, and are kept as who agreed.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, refuse } from '#kit'
import { canonicalAccount } from '#modules/core'
import { listingInput, requireTerm, setListing } from '../../../../terms'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: listingInput,
}, async (event, { actor, input, unit }) => {
  const term = await requireTerm(getRouterParam(event, 'id', { decode: true })!)
  const own = !!actor.accountId && await canonicalAccount(actor.accountId) === await canonicalAccount(term.accountId)
  if (!own && !(await can(actor, 'governance.term.manage', ['governance.post', term.postId])).allowed)
    refuse('core.access.denied', 'Only the holder, or someone who manages the committee, can change this.', { status: 403 })
  await setListing(unit.view(), actor, term, input)
  return { ok: true }
})
