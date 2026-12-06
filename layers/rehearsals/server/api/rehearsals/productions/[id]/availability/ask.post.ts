// RH-20 (rule F1): asks the team for their availability over the rehearsal period by a date.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { askTeam } from '../../../../../availability-grid'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ dueOn: z.iso.date(), message: z.string().trim().max(1000).nullable() }).strict(), // not-policy: as Availability's message
}, async (event, { actor, input, unit }) => askTeam(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, { dueOn: input.dueOn, message: input.message || null }))
