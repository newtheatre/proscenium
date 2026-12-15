// GV-01.2: edit, sort, archive or restore a post. Its terms keep pointing at an archived one.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changePost, postPatch, requirePost } from '../../../posts'

export default defineRoute({
  ability: 'governance.post.manage',
  record: event => ['governance.post', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: postPatch,
}, async (_event, { input, record, unit }) => {
  await changePost(unit.view(), await requirePost(record!.id), input)
  return { ok: true }
})
