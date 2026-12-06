// Removes one entry, found by typing its value (V19). See server/list-entries.ts.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, first, refuse } from '#kit'
import { hashValue, requireList } from '../../../../../lists'
import { removeEntry } from '../../../../../list-entries'

export default defineRoute({
  ability: 'membership.verification-list.manage',
  record: event => ['membership.verification-list', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ value: z.string().trim().min(1).max(254) }), // not-policy: an address's bound
}, async (_event, { input, record, unit }) => {
  const list = await requireList(record!.id)
  const hash = await hashValue(list.keyKind, input.value)
  if (!(await first('SELECT 1 FROM membership_verification_entries WHERE list_id = ? AND key_hash = ?', list.id, hash)))
    refuse('membership.list.not-found', 'That is not on this list.', { status: 404 })
  await removeEntry(unit, list.id, { hash })
  return { removed: true }
})
