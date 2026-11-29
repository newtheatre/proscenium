// GV-03.1 and .4: end a term early with a reason; "recorded in error" removes it from history. Never
// one's own term (T3), an Owner excepted; the holder resigns instead.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { endInput, endTerm, refuseOwnTerm, requireTerm } from '../../../../terms'

export default defineRoute({
  ability: 'governance.term.manage',
  record: event => ['governance.term', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: endInput,
}, async (_event, { actor, input, record, unit }) => {
  const term = await requireTerm(record!.id)
  await refuseOwnTerm(actor, term.accountId)
  await endTerm(unit.view(), actor, term, input)
  return { ok: true }
})
