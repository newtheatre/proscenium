// Publishes the draft as the message's next version; messages sent from now on use it (C-31).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { publishDraft } from '../../../../notifications/templates'

export default defineRoute({ ability: 'core.template.edit', rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) =>
  publishDraft(unit, getRouterParam(event, 'type', { decode: true }) ?? ''))
