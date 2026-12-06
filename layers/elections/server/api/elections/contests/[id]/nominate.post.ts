// EL-12 (screen 4): a member nominates someone else by their address; the nominee is asked to accept.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireContest } from '../../../../contests'
import { nominateInput } from '../../../../input'
import { nominate } from '../../../../nominate'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: nominateInput,
}, async (_event, { actor, record, input, unit }) => {
  return nominate(unit.view(), actor, await requireContest(record!.id), input)
})
