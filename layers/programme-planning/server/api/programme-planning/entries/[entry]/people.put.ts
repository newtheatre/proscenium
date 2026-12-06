// N2 and W7: the entry's contacts and members, replaced as a set.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { peopleInput, setPeople } from '../../../../people'

export default defineRoute({
  ability: 'programme-planning.entry.manage',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: peopleInput,
}, async (_event, { input, record, unit }) => {
  await setPeople(unit, record!.id, input)
  return { ok: true }
})
