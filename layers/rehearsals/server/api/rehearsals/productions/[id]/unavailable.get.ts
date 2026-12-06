// P1's unavailable strip (rule F2): who is busy over each day's usual call time in the week from `week`.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { stripFor } from '../../../../strip'

export default defineRoute({
  ability: 'rehearsals.schedule.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.object({ week: z.iso.date() }),
}, async (event, { actor, input }) => stripFor(actor, getRouterParam(event, 'id', { decode: true })!, input.week))
