// EL-29: a show of hands on a motion; a correction is another tally.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { tallyInput } from '../../../../input'
import { recordTally } from '../../../../paper'

export default defineRoute({
  ability: 'elections.register.check-in',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: tallyInput,
}, async (_event, { actor, input, record, unit }) => {
  await recordTally(unit.view(), actor, record!.id, input)
  return { ok: true }
})
