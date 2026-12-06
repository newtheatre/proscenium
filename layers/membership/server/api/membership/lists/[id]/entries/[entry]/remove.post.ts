// Removes one entry found by its name (V19), by its id. See server/list-entries.ts.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, first, refuse } from '#kit'
import { requireList } from '../../../../../../lists'
import { removeEntry } from '../../../../../../list-entries'

export default defineRoute({
  ability: 'membership.verification-list.manage',
  record: event => ['membership.verification-list', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { record, unit }) => {
  const list = await requireList(record!.id)
  const id = getRouterParam(event, 'entry', { decode: true }) ?? ''
  if (!(await first('SELECT 1 FROM membership_verification_entries WHERE list_id = ? AND id = ?', list.id, id)))
    refuse('membership.list.not-found', 'That is not on this list.', { status: 404 })
  await removeEntry(unit, list.id, { id })
  return { removed: true }
})
