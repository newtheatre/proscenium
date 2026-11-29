// FR-25: makes the claim ready to download and submit; the rate is fixed.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { makeReady } from '../../../../claims'

export default defineRoute({ ability: 'fundraising.claim.prepare', record: event => ['fundraising.claim', getRouterParam(event, 'id')], rateLimit: 'write', idempotent: true }, async (_event, { actor, record, unit }) => {
  await makeReady(unit.view(), actor, record!.id)
  return { ok: true }
})
