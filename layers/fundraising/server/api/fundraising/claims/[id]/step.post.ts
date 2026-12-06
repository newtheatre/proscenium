// FR-25: the preparing steps of a claim: gather its gifts again, make it ready (the rate is fixed),
// take a ready claim back to draft, or cancel one not yet submitted, freeing its gifts.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { cancelClaim, makeReady, refreshClaim, reopenClaim } from '../../../../claims'

export default defineRoute({
  ability: 'fundraising.claim.prepare',
  record: event => ['fundraising.claim', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ step: z.enum(['refresh', 'ready', 'reopen', 'cancel']) }).strict(),
}, async (_event, { input, actor, record, unit }) => {
  const id = record!.id
  const view = unit.view()
  if (input.step === 'ready') await makeReady(view, actor, id)
  else await { refresh: refreshClaim, reopen: reopenClaim, cancel: cancelClaim }[input.step](view, id)
  return { ok: true }
})
