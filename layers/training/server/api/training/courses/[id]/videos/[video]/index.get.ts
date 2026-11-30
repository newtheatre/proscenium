// VD8: which published versions use a video, for the confirmation before deleting it.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { videoUse } from '../../../../../../video-sweep'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { record }) => videoUse(record!.id, getRouterParam(event, 'video')!))
