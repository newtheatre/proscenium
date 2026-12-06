// Add Gift Aid (P5, FR-22): the gift an emailed link opens, while a declaration would cover it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { giftAidLink } from '../../../../gift-aid-link'

export default defineRoute({ public: true, tokens: ['token'], rateLimit: 'presented-value' }, event => giftAidLink(getRouterParam(event, 'token', { decode: true })!))
