// Not the same person (ID-49): the pair is not suggested again. Undo is merge-suggestions/restore.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { dismissSuggestion } from '../../../../identity/merge-suggestions'

export default defineRoute({
  ability: 'core.account.merge',
  rateLimit: 'write',
  input: z.object({ accountIds: z.tuple([z.string().max(40), z.string().max(40)]) }), // not-policy: ids are short
}, async (_event, { input, unit, actor }) => {
  await dismissSuggestion(unit, actor.accountId!, input.accountIds)
  return { ok: true }
})
