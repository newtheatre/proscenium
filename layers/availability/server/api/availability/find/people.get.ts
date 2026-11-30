// Find a time's person picker (F1): people found by name, kept to those the organiser may plan for,
// so a team lead without core.account.search still names people from their own groups.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { searchAccounts } from '#modules/core'
import { plannable } from '../../../planning'

export default defineRoute({
  ability: 'availability.find.use',
  rateLimit: 'default',
  input: z.object({ q: z.string().trim().min(3).max(120) }), // not-policy: the search index needs three letters
}, async (_event, { actor, input }) => {
  const found = await searchAccounts(input.q)
  const { people } = await plannable(actor, { accountIds: found.map(p => p.id) })
  return { people: found.filter(p => people.includes(p.id)) }
})
