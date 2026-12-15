// Undo "not the same person" (ID-49): the pair may be suggested again.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { restoreSuggestion } from '../../../../identity/merge-suggestions'

export default defineRoute({
  ability: 'core.account.merge',
  rateLimit: 'write',
  input: z.object({ accountIds: z.tuple([z.string().max(40), z.string().max(40)]) }), // not-policy: ids are short
}, async (_event, { input, unit }) => {
  await restoreSuggestion(unit, input.accountIds)
  return { ok: true }
})
