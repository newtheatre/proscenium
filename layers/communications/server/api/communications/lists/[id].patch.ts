// COM-01: a list's name, description and offers; its side and basis only while nobody is on it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { listChangeInput } from '../../../inputs'
import { changeList } from '../../../lists'

export default defineRoute({
  ability: 'communications.list.manage',
  record: event => ['communications.list', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: listChangeInput,
}, async (_event, { input, record, unit }) => {
  await changeList(unit, record!.id, input)
  return { listId: record!.id }
})
