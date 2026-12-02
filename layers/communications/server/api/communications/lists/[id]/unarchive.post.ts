// COM-01: an archived list back in use, so people can join it and it can be sent to again.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { unarchiveList } from '../../../../lists'

export default defineRoute({
  ability: 'communications.list.manage',
  record: event => ['communications.list', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}),
}, async (_event, { record, unit }) => {
  unarchiveList(unit, record!.id)
  return { listId: record!.id }
})
