// GV-01.2: a new post in a body, put last in its order.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, refuse } from '#kit'
import { requireBody } from '../../../../bodies'
import { addPost, postInput } from '../../../../posts'

export default defineRoute({
  ability: 'governance.post.manage',
  record: event => ['governance.body', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: postInput,
}, async (_event, { input, record, unit }) => {
  const body = await requireBody(record!.id)
  if (body.archived) refuse('governance.body.archived', `${body.name} is archived.`, { status: 409, remedy: 'Restore it first.' })
  return { id: await addPost(unit.view(), body.id, input) }
})
