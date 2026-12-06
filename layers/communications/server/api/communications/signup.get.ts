// The sign-up component's lists (COM-03): for each key it names, the list's name and its consent
// wording. Only active open lists answer; anything else refuses as one unknown list.
import { getQuery } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { signupLists } from '../../signup'
import { signupInput } from '../../inputs'

const query = z.object({ lists: signupInput.shape.lists, locale: signupInput.shape.locale })

export default defineRoute({ public: true, rateLimit: 'default' }, async (event) => {
  const raw = getQuery(event)
  const parsed = query.safeParse({ lists: String(raw.lists ?? '').split(',').filter(Boolean), locale: raw.locale ?? undefined })
  if (!parsed.success) refuse('communications.signup.unknown-list', 'One of these lists cannot be joined here.', { status: 422 })
  return { lists: await signupLists(parsed.data.lists, parsed.data.locale) }
})
