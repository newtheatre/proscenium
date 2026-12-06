// The meeting desk's person search (EL-27): core's picker answer, a name and enough to tell two people
// apart, under the teller's ability on this election.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { searchAccounts } from '#modules/core'

export default defineRoute({
  ability: 'elections.register.check-in',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.object({ q: z.string().trim().min(3).max(120) }), // not-policy: the search index needs three letters
}, async (_event, { input }) => ({ people: await searchAccounts(input.q) }))
