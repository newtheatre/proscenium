// The post page's data: the post, its body and its terms, newest first, and what the reader may change.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { requireBody } from '../../../bodies'
import { requirePost } from '../../../posts'
import { termsOfPost } from '../../../terms'

export default defineRoute({
  ability: 'governance.term.view',
  record: event => ['governance.post', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const post = await requirePost(record!.id)
  const ref = ['governance.post', post.id] as const
  const [body, terms, edit, manage, handover] = await Promise.all([
    requireBody(post.bodyId), termsOfPost(post.id), can(actor, 'governance.post.manage', ref), can(actor, 'governance.term.manage', ref), can(actor, 'governance.handover.manage'),
  ])
  return { post, body, terms, mayEdit: edit.allowed, mayManageTerms: manage.allowed, mayManageHandover: handover.allowed }
})
