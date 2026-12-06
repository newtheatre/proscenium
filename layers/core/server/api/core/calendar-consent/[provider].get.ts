// Start connecting a calendar (ID-48): a redirect to the provider's consent page, for the signed-in
// person only, on behalf of the module named in `for`.
import { getRouterParam, setResponseStatus } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { startCalendarConsent } from '../../../identity/calendar-consent'
import { safeNext } from '../../../identity/web'

export default defineRoute({ practice: 'refuse',
  ability: 'signed-in',
  rateLimit: 'default',
  input: z.object({ for: z.string().min(1).max(100), back: z.string().max(512) }), // not-policy: a contribution id and a return path are short
}, async (event, { actor, input }) => {
  const to = await startCalendarConsent(event, getRouterParam(event, 'provider', { decode: true }) ?? '', { accountId: actor.accountId!, for: input.for, back: safeNext(input.back) ?? '/' })
  setResponseStatus(event, 302) // not-policy: HTTP Found
  event.res.headers.set('location', to)
  return ''
})
