// EL-28: a batch of paper ballots for one contest, entered by a teller.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { papersInput } from '../../../../input'
import { enterPapers } from '../../../../paper'

export default defineRoute({
  ability: 'elections.register.check-in',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: papersInput,
}, async (_event, { input, record, unit }) => {
  await enterPapers(unit.view(), record!.id, input)
  return { ok: true }
})
