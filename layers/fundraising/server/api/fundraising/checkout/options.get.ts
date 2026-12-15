// The checkout gift card's choices for a payment of the amount given (FR-14, P6). Public.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { checkoutOptions } from '../../../checkout'

const input = z.object({ amountMinor: z.coerce.number().int().min(0).max(100_000_000) }).strict() // not-policy: shape bound

export default defineRoute({ public: true, rateLimit: 'default', input }, async (_event, { input }) => ({ options: await checkoutOptions(input.amountMinor) }))
