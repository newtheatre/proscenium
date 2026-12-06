// COM-07, COM-09: "Leave this list" or "Stop all mailings", on a button press. Harmless to repeat.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { leaveByLink, stopAllByLink } from '../../../links'

export default defineRoute({ public: true, rateLimit: 'public-form', tokens: ['token'], input: z.object({ action: z.enum(['leave', 'stop-all']) }).strict() }, async (event, { input, unit }) => {
  const token = getRouterParam(event, 'token', { decode: true }) ?? ''
  await (input.action === 'leave' ? leaveByLink(unit.view(), token) : stopAllByLink(unit.view(), token))
  return { done: input.action }
})
