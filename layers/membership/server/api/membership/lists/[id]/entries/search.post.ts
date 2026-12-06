// Finds entries by the name on them (V19), so a row can be redacted without its reference. Answers
// each match's name, end date and whether a membership used it, never the list. Audited as a read.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireList } from '../../../../../lists'
import { entriesByName } from '../../../../../list-entries'

export default defineRoute({
  ability: 'membership.verification-list.manage',
  record: event => ['membership.verification-list', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ name: z.string().trim().min(2).max(100) }), // not-policy: a name's bounds
}, async (_event, { input, record, unit }) => {
  const list = await requireList(record!.id)
  const entries = await entriesByName(list.id, input.name)
  unit.audit({ action: 'read', record: ['membership.verification-list', list.id], detail: { search: 'name', matches: entries.length } })
  return { entries }
})
