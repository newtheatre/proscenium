// COM-07: "Email me a link to my lists", to the subscription's own address. Always answers the same.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { sendPreferencesLink } from '../../../../links'

export default defineRoute({ public: true, rateLimit: 'public-form', tokens: ['token'], input: z.object({}).strict() }, async (event, { unit }) => {
  await sendPreferencesLink(unit.view(), getRouterParam(event, 'token', { decode: true }) ?? '')
  return { sent: true }
})
