// The thanks page (P4), for whoever holds the gift's link.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { thanksFor } from '../../../../giving'

export default defineRoute({ public: true, tokens: ['token'], rateLimit: 'presented-value' }, event => thanksFor(getRouterParam(event, 'token', { decode: true })!))
