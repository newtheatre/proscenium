// Whether a swap's payment has arrived (BO-55): asks the provider now, then says only where the swap
// stands, since once made the booking's old link no longer opens it.
import { z } from 'zod'
import { defineRoute, idSchema } from '#kit'
import { checkExchange } from '../../../../../buyer-exchange'

export default defineRoute({
  public: true,
  rateLimit: 'default',
  input: z.object({ exchangeId: idSchema('exch') }).strict(),
}, async (_event, { input }) => checkExchange(input.exchangeId))
