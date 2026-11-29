// GV-02: record who holds a post, guarded by seats, requirements and the not-yourself rule.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePost } from '../../../../posts'
import { recordTerm, termInput } from '../../../../terms'

export default defineRoute({
  ability: 'governance.term.manage',
  record: event => ['governance.post', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: termInput,
}, async (_event, { actor, input, record, unit }) => ({ id: await recordTerm(unit.view(), actor, await requirePost(record!.id), input) }))
