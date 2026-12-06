// W8: what the entry needs from a space, required or preferred, replaced as a set.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { setNeeds, needsInput } from '../../../../entry'

export default defineRoute({
  ability: 'programme-planning.entry.manage',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: needsInput,
}, async (_event, { input, record, unit }) => {
  await setNeeds(unit, record!.id, input)
  return { ok: true }
})
