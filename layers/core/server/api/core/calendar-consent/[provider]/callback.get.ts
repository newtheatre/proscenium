// The provider sends the browser back here after a calendar consent (ID-48). The module keeps the
// token and names the page to return to; nothing here signs anyone in.
import { getRouterParam, setResponseStatus } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { finishCalendarConsent } from '../../../../identity/calendar-consent'

export default defineRoute({ practice: 'refuse',
  public: true,
  rateLimit: 'default',
  input: z.object({ code: z.string().max(2048).optional(), state: z.string().max(200).optional(), error: z.string().max(200).optional() }), // not-policy: lengths providers' values fit in
}, async (event, { actor, input, unit }) => {
  const to = await finishCalendarConsent(unit.view(), event, { ...input, provider: getRouterParam(event, 'provider', { decode: true }) ?? '', accountId: actor.accountId ?? null })
  setResponseStatus(event, 302) // not-policy: HTTP Found
  event.res.headers.set('location', to)
  return ''
})
