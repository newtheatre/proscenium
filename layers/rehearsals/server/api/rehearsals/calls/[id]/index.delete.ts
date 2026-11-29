// A draft call is deleted and its room booking cancelled in the same save (B3). Nobody is told.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { deleteDraft, requireCall } from '../../../../calls'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { unit, actor }) => {
  await deleteDraft(unit.view(), actor, await requireCall(getRouterParam(event, 'id')!))
  return { deleted: true }
})
