// More time on a basket (BO-24): once, in its last minute, for whoever holds its token.
import { getHeader, getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { extendBasket } from '../../../../basket-extension'

export default defineRoute({
  public: true,
  rateLimit: 'write',
  input: z.object({}).strict(),
}, (event, { unit }) => extendBasket(unit.view(), getRouterParam(event, 'id')!, getHeader(event, 'x-basket-token') ?? ''))
