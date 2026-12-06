// VD8: delete a video from Stream at once. Where a published version uses it, `confirm` must be sent.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { deleteVideoNow } from '../../../../../../video-sweep'
import { deleteVideoInput } from '../../../../../../inputs'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: deleteVideoInput,
}, async (event, { record, input, unit }) => deleteVideoNow(unit.view(), record!.id, getRouterParam(event, 'video', { decode: true })!, input))
