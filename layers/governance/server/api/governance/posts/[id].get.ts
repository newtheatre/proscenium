// The post page's data: the post, its body, its terms newest first, what its holders must meet, and
// what the reader may change.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, requirements } from '#kit'
import { requireBody } from '../../../bodies'
import { requirePost } from '../../../posts'
import { termsOfPost } from '../../../terms'

export default defineRoute({
  ability: 'governance.term.view',
  record: event => ['governance.post', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const post = await requirePost(record!.id)
  const ref = ['governance.post', post.id] as const
  const [body, terms, edit, manage, handover, described] = await Promise.all([
    requireBody(post.bodyId), termsOfPost(post.id), can(actor, 'governance.post.manage', ref), can(actor, 'governance.term.manage', ref), can(actor, 'governance.handover.manage'),
    requirements.describe(post.requirements),
  ])
  // A requirement whose module is off is left out of describe; the page names it as such.
  const needs = post.requirements.map(r => ({ ref: r, label: described[r]?.label ?? null }))
  return { post, body, terms, requirements: needs, mayEdit: edit.allowed, mayManageTerms: manage.allowed, mayManageHandover: handover.allowed }
})
