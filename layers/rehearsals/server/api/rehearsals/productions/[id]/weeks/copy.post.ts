// Copy week (RH-16): the week from `from` made again a week later as drafts.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { copyWeek } from '../../../../../copy-week'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ from: z.iso.date() }).strict(),
}, async (event, { input, unit, actor }) => copyWeek(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input.from))
