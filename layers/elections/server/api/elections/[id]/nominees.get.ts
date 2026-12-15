// The nominee picker (EL-12, N3): a member of the electorate, while nominations are open, finds others
// it includes by name. Names only: never an address or how long someone has been a member.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { nomineesFor } from '../../../nominate'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
  input: z.object({ q: z.string().trim().min(3).max(120) }), // not-policy: the search index needs three letters
}, async (event, { actor, input }) => ({ people: await nomineesFor(actor, await requireElection(getRouterParam(event, 'id') ?? ''), input.q) }))
