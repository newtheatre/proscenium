// PP-02: an entry's details changed, any of them at once.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { updateEntry, entryPatch } from '../../../../entry'

export default defineRoute({
  ability: 'programme-planning.entry.manage',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: entryPatch,
}, async (_event, { input, record, unit }) => {
  await updateEntry(unit, record!.id, input)
  return { ok: true }
})
