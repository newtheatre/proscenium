// The owner picker in the document form: the live posts, and people found by name for a document
// owned by a person. Document managers only; the same answer as core's picker, never contact details.
import { z } from 'zod'
import { all, defineRoute } from '#kit'
import { searchAccounts } from '#modules/core'

export default defineRoute({
  ability: 'governance.document.manage',
  rateLimit: 'default',
  input: z.object({ q: z.string().trim().min(3).max(120).optional() }), // not-policy: the search index needs three letters
}, async (_event, { input }) => input.q
  ? { people: await searchAccounts(input.q) }
  : { posts: await all<{ id: string, name: string, bodyName: string }>(
      `SELECT p.id, p.name, b.name AS bodyName FROM governance_posts p JOIN governance_bodies b ON b.id = p.body_id
        WHERE p.archived_at IS NULL AND b.archived_at IS NULL ORDER BY b.sort_order, p.sort_order, lower(p.name)`) })
