// Open staff tabs by name, for the till's "Staff tabs" (part 6). Any seller may settle one, so all see them.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { staffTabsNamed } from '../../../../tabs'

export default defineRoute({
  ability: 'bar.sale.sell',
  rateLimit: 'default',
  input: z.object({ q: z.string().trim().min(1).max(80) }), // not-policy: a name's length
}, async (_event, { input }) => ({ tabs: await staffTabsNamed(input.q) }))
