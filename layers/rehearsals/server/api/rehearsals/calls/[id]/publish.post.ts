// S4: one draft call published on its own.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { publishCall, requireCall } from '../../../../calls'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
  idempotent: true,
}, async (event, { unit }) => {
  await publishCall(unit.view(), await requireCall(getRouterParam(event, 'id')!))
  return { published: true }
})
