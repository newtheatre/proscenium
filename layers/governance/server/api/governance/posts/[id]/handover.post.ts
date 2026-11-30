// "Open handover" on a post (screens, Committee): its next pack now rather than when the daily task
// would open it, or the pack already open. Answers the pack's id.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { openNow } from '../../../../handover/open'
import { requirePost } from '../../../../posts'

export default defineRoute({
  ability: 'governance.handover.manage',
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { unit }) => {
  const post = await requirePost(getRouterParam(event, 'id', { decode: true }) ?? '')
  return { id: await openNow(unit.view(), post.id) }
})
