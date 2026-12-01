// Merge suggestions (ID-49): pairs of accounts that may be one person, with the reasons, most likely
// first. `accountId` narrows them to one person's page. Nothing is merged from here.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { mergeSuggestions } from '../../../identity/merge-suggestions'

export default defineRoute({
  ability: 'core.account.merge',
  rateLimit: 'default',
  input: z.object({ accountId: z.string().max(40).optional() }), // not-policy: ids are short
}, async (_event, { input }) => mergeSuggestions(input.accountId))
