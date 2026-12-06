// The preferences page (S15): the person's lists on that side and the open ones; names nothing else (T1).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { preferencesView } from '../../../links'

export default defineRoute({ public: true, rateLimit: 'public-form', tokens: ['token'] }, async event => preferencesView(getRouterParam(event, 'token', { decode: true }) ?? ''))
