// VD1: a one-time Stream upload address for a video of this course; the browser sends the file there.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { noInput } from '../../../../../inputs'
import { startUpload } from '../../../../../videos'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: noInput,
}, async (_event, { record, actor, unit }) => startUpload(unit.view(), actor, record!.id))
