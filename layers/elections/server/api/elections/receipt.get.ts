// Screen 8, EL-21: anyone checks a receipt code; the answer names contests, never choices.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { checkReceipt } from '../../voting'

export default defineRoute({
  public: true,
  rateLimit: 'write',
  input: z.object({ code: z.string().trim().min(1).max(40) }), // not-policy: a code with its dashes and spaces
}, async (_event, { input }) => ({ found: await checkReceipt(input.code) }))
