// PP-02: the collections an entry is in before it has a production, replaced as a set.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { setCollections, collectionsInput } from '../../../../entry'

export default defineRoute({
  ability: 'programme-planning.entry.manage',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry')],
  rateLimit: 'write',
  idempotent: true,
  input: collectionsInput,
}, async (_event, { input, record, unit }) => {
  await setCollections(unit, record!.id, input)
  return { ok: true }
})
