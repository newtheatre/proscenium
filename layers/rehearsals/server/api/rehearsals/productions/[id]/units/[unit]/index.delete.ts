// A unit no call has used.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { deleteUnit } from '../../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { unit }) => {
  await deleteUnit(unit.view(), getRouterParam(event, 'id', { decode: true })!, getRouterParam(event, 'unit', { decode: true })!)
  return { ok: true }
})
