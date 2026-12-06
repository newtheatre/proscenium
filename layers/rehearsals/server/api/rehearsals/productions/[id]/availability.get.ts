// P4's grid (RH-24; rule F2): up to four weeks of the rehearsal period from `from`, and the team's request.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { gridFor } from '../../../../availability-grid'

export default defineRoute({
  ability: 'rehearsals.schedule.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.object({ from: z.iso.date() }),
}, async (event, { actor, input }) => gridFor(actor, getRouterParam(event, 'id', { decode: true })!, input.from))
