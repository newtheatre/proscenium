// W6: when the entry can, cannot and would rather play, replaced as a set.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { setWindows, windowsInput } from '../../../../entry'

export default defineRoute({
  ability: 'programme-planning.entry.manage',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: windowsInput,
}, async (_event, { input, record, unit }) => {
  await setWindows(unit, record!.id, input)
  return { ok: true }
})
