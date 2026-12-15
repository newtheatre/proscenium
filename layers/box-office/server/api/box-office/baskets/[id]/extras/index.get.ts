// What else the basket's payment offers beside the tickets (payments.checkout-extra), such as a gift,
// for whoever holds its token. Nothing while it is free, reserve only, or past checkout.
import { getHeader, getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { basketOffers } from '../../../../../checkout'

export default defineRoute({ public: true, rateLimit: 'default' }, async (event) => {
  return { offers: await basketOffers(getRouterParam(event, 'id')!, getHeader(event, 'x-basket-token') ?? '') }
})
