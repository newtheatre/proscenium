// Goes back to the words the message shipped with, as a new version (C-31).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { useShipped } from '../../../../notifications/templates'

export default defineRoute({ ability: 'core.template.edit', rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) =>
  useShipped(unit, getRouterParam(event, 'type', { decode: true }) ?? ''))
