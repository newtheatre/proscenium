// EL-25, D3: someone who voted, or a candidate, challenges a provisional result within the window.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { challenge } from '../../../../challenges'
import { challengeInput } from '../../../../input'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.result', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: challengeInput,
}, async (_event, { actor, record, input, unit }) => {
  await challenge(unit.view(), actor, record!.id, input.text)
  return { ok: true }
})
