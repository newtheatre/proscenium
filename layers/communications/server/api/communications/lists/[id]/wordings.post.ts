// COM-02: a new version of the sentence beside the tick box; earlier versions stay as evidence.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { wordingInput } from '../../../../inputs'
import { publishWording } from '../../../../lists'

export default defineRoute({
  ability: 'communications.list.manage',
  record: event => ['communications.list', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: wordingInput,
}, async (_event, { input, record, actor, unit }) => ({ wordingId: await publishWording(unit, record!.id, input, actor.accountId ?? null) }))
