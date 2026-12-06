// Throws a message's draft away; the words in use stay as they are (C-31).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { discardDraft } from '../../../../notifications/templates'

export default defineRoute({ ability: 'core.template.edit', rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) => {
  await discardDraft(unit, getRouterParam(event, 'type', { decode: true }) ?? '')
  return { discarded: true }
})
