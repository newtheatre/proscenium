// A place on a waiting list, for whoever has the link in its joining email.
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { placeByToken } from '../../../waiting-list'

export default defineRoute({ public: true, rateLimit: 'default', input: z.object({ token: z.string().min(16).max(128) }).strict() }, async (_event, { input }) => { // not-policy: token length bounds
  const place = await placeByToken(input.token)
  if (!place) refuse('box-office.waitlist.not-found', 'This link does not open a place on a waiting list.', { status: 404 })
  return place
})
