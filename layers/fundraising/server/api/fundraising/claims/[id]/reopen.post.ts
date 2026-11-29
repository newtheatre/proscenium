// FR-25: takes a ready claim back to draft to change it.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { reopenClaim } from '../../../../claims'

export default defineRoute({ ability: 'fundraising.claim.prepare', record: event => ['fundraising.claim', getRouterParam(event, 'id')], rateLimit: 'write', idempotent: true }, async (_event, { record, unit }) => {
  await reopenClaim(unit.view(), record!.id)
  return { ok: true }
})
