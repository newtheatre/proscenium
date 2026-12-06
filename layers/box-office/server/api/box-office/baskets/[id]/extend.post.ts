// More time on a basket (BO-24): once, in its last minute, for whoever holds its token.
import { getRequestHeader, getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { extendBasket } from '../../../../basket-extension'

export default defineRoute({
  public: true,
  rateLimit: 'write',
  input: z.object({}).strict(),
}, (event, { unit }) => extendBasket(unit.view(), getRouterParam(event, 'id', { decode: true })!, getRequestHeader(event, 'x-basket-token') ?? ''))
