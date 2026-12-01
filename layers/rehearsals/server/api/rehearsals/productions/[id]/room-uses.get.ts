// P1's room uses (RH-15): what else takes the production's rooms over the week from `week`.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { roomUsesFor } from '../../../../room-uses'

export default defineRoute({
  ability: 'rehearsals.schedule.view',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'default',
  input: z.object({ week: z.iso.date() }),
}, async (event, { actor, input }) => roomUsesFor(actor, getRouterParam(event, 'id')!, input.week))
