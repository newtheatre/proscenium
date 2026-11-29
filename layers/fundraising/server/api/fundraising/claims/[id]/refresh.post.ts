// FR-25: gathers the claim's gifts again, at the current rate.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { refreshClaim } from '../../../../claims'

export default defineRoute({ ability: 'fundraising.claim.prepare', record: event => ['fundraising.claim', getRouterParam(event, 'id')], rateLimit: 'write', idempotent: true }, async (_event, { record, unit }) => {
  await refreshClaim(unit.view(), record!.id)
  return { ok: true }
})
