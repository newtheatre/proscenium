// The parked sales at an outlet, with each basket for the panel to take up (BAR-15).
import { z } from 'zod'
import { defineRoute } from '#kit'
import { parkedAt } from '../../../parking'

export default defineRoute({
  ability: 'bar.sale.sell',
  rateLimit: 'default',
  input: z.object({ outlet: z.string().min(1).max(64) }), // not-policy: an id's length
}, async (_event, { input }) => ({ sales: await parkedAt(input.outlet) }))
