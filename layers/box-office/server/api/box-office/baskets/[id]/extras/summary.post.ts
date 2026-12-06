// The lines and amount the buyer's choice of extras adds to the basket, so the total shown is the
// one checkout will expect. Reads only.
import { z } from 'zod'
import { getRequestHeader, getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { basketExtras } from '../../../../../checkout'
import { extrasInput } from '../../../../../extras'

export default defineRoute({
  public: true,
  rateLimit: 'default',
  input: z.object({ extras: extrasInput }).strict(),
}, async (event, { input }) => {
  return basketExtras(getRouterParam(event, 'id', { decode: true })!, getRequestHeader(event, 'x-basket-token') ?? '', input.extras)
})
