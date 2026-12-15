// A production's rehearsal schedule and its calls, shaped by rules V1 to V3 for whoever asks.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { scheduleFor } from '../../../../schedule-view'

export default defineRoute({
  ability: 'rehearsals.schedule.read',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { actor }) => scheduleFor(actor, getRouterParam(event, 'id')!))
