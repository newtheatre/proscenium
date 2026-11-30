// FR-27, M3: records HMRC's payment into the bank, and any difference from the claim with its reason.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { paidFields, recordClaimPaid } from '../../../../claim-money'

export default defineRoute({ ability: 'fundraising.claim.submit', record: event => ['fundraising.claim', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', idempotent: true, input: paidFields }, async (_event, { input, actor, record, unit }) => {
  await recordClaimPaid(unit.view(), actor, record!.id, input)
  return { ok: true }
})
