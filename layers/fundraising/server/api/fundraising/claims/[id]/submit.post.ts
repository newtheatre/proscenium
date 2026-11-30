// FR-27, M2: records that the schedule was uploaded to Charities Online; the gifts become claimed.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { submitClaim, submitFields } from '../../../../claim-money'

export default defineRoute({ ability: 'fundraising.claim.submit', record: event => ['fundraising.claim', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', idempotent: true, input: submitFields }, async (_event, { input, actor, record, unit }) => {
  await submitClaim(unit.view(), actor, record!.id, input)
  return { ok: true }
})
