// FR-50: records a funder's payment against an award into the bank; more than the award needs confirming with a reason.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireGrant } from '../../../../grants'
import { grantPaymentFields, recordGrantPayment } from '../../../../grant-money'

export default defineRoute({
  ability: 'fundraising.grant.manage',
  record: event => ['fundraising.grant', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: grantPaymentFields,
}, async (_event, { actor, input, record, unit }) => {
  await recordGrantPayment(unit.view(), actor, await requireGrant(record!.id), input)
  return { grantId: record!.id }
})
