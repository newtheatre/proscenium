// The owner picker in the document form: the live posts, and people found by name for a document
// owned by a person. For document managers, or on a record for whoever may file a kind there (GV-16).
import { z } from 'zod'
import { all, can, defineRoute, refuse } from '#kit'
import type { Actor } from '#kit'
import { searchAccounts } from '#modules/core'
import { recordKinds } from '../../../register/attached'

async function mayPick(actor: Actor, record: { recordType?: string, recordId?: string }): Promise<boolean> {
  if ((await can(actor, 'governance.document.manage')).allowed) return true
  return !!record.recordType && !!record.recordId && (await recordKinds(actor, record.recordType, record.recordId)).some(k => k.mayCreate)
}

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
  input: z.object({
    q: z.string().trim().min(3).max(120).optional(), // not-policy: the search index needs three letters
    recordType: z.string().min(1).max(100).optional(), // not-policy: a sane length for a record type
    recordId: z.string().min(1).max(100).optional(), // not-policy: a sane length for an id
  }),
}, async (_event, { actor, input }) => {
  if (!await mayPick(actor, input)) refuse('core.access.denied', 'You cannot choose who owns a document.', { status: 403 })
  return input.q
    ? { people: await searchAccounts(input.q) }
    : { posts: await all<{ id: string, name: string, bodyName: string }>(
        `SELECT p.id, p.name, b.name AS bodyName FROM governance_posts p JOIN governance_bodies b ON b.id = p.body_id
          WHERE p.archived_at IS NULL AND b.archived_at IS NULL ORDER BY b.sort_order, p.sort_order, lower(p.name)`) }
})
