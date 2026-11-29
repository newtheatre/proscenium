// FR-25: cancels a claim not yet submitted, freeing its gifts.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { cancelClaim } from '../../../../claims'

export default defineRoute({ ability: 'fundraising.claim.prepare', record: event => ['fundraising.claim', getRouterParam(event, 'id')], rateLimit: 'write', idempotent: true }, async (_event, { record, unit }) => {
  await cancelClaim(unit.view(), record!.id)
  return { ok: true }
})
