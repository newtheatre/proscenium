// A production's rehearsal schedule and its calls, shaped by rules V1 to V3 for whoever asks.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { scheduleFor } from '../../../../schedule-view'

export default defineRoute({
  ability: 'rehearsals.schedule.read',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { actor }) => scheduleFor(actor, getRouterParam(event, 'id', { decode: true })!))
