// The choices in a meeting's forms: the body's live posts and the theatre's spaces, or people found by
// name for a presenter, an attendee or an action's owner (the same answer as core's picker).
import { z } from 'zod'
import { all, defineRoute, requireAbility } from '#kit'
import { listVenues, searchAccounts } from '#modules/core'

async function spaces(): Promise<{ id: string, label: string }[]> {
  const venues = await listVenues()
  return venues.flatMap(v => v.spaces.filter(s => !s.archived).map(s => ({ id: s.id, label: venues.length > 1 ? `${s.name}, ${v.name}` : s.name })))
}

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
  input: z.object({ bodyId: z.string().min(1), q: z.string().trim().min(3).max(120).optional() }), // not-policy: the search index needs three letters
}, async (_event, { actor, input }) => {
  await requireAbility(actor, 'governance.meeting.manage', ['governance.body', input.bodyId])
  if (input.q) return { people: await searchAccounts(input.q) }
  const posts = await all<{ id: string, name: string }>('SELECT id, name FROM governance_posts WHERE body_id = ? AND archived_at IS NULL ORDER BY sort_order, lower(name)', input.bodyId)
  return { posts, spaces: await spaces() }
})
