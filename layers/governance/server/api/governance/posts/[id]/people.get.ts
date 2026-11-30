// The person picker in "Record a term": whoever records terms of this post may find people for it,
// without the site-wide people search. The same answer as core's picker, never contact details.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { searchAccounts } from '#modules/core'

export default defineRoute({
  ability: 'governance.term.manage',
  record: event => ['governance.post', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.object({ q: z.string().trim().min(3).max(120) }), // not-policy: the search index needs three letters
}, async (_event, { input }) => ({ people: await searchAccounts(input.q) }))
