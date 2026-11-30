// EL-05: a member stands in a seat contest, with a ballot name and a manifesto (N1, N2).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireContest } from '../../../../contests'
import { standInput } from '../../../../input'
import { stand } from '../../../../nominations'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: standInput,
}, async (_event, { actor, record, input, unit }) => {
  return stand(unit.view(), actor, await requireContest(record!.id), input)
})
