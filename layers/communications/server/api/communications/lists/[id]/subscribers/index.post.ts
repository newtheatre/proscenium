// COM-10: add one person by hand. An open audience list asks how they gave consent; nobody who left an
// audience list is put back by staff.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { addByStaff } from '../../../../../subscribers'
import { subscriberInput } from '../../../../../inputs'

export default defineRoute({ ability: 'communications.subscriber.manage', record: e => ['communications.list', getRouterParam(e, 'id', { decode: true })], rateLimit: 'write', idempotent: true, input: subscriberInput }, async (event, { input, actor, unit }) => {
  const result = await addByStaff(unit.view(), actor, { listId: getRouterParam(event, 'id', { decode: true }) ?? '', ...input })
  return { state: result.state, moved: result.moved }
})
