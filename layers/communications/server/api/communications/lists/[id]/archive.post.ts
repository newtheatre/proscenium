// COM-01: archiving stops sign-up and new mailings; the list and its history stay.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { archiveList } from '../../../../lists'

export default defineRoute({
  ability: 'communications.list.manage',
  record: event => ['communications.list', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}),
}, async (_event, { record, unit }) => {
  archiveList(unit, record!.id)
  return { listId: record!.id }
})
