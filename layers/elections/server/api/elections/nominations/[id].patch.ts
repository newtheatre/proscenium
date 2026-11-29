// The nominee corrects their ballot name or manifesto while nominations are open and it is undecided.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { standInput } from '../../../input'
import { amend, requireOwnNomination } from '../../../nominations'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.nomination', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: standInput,
}, async (_event, { actor, record, input, unit }) => {
  await amend(unit.view(), await requireOwnNomination(actor, record!.id), input)
  return { ok: true }
})
