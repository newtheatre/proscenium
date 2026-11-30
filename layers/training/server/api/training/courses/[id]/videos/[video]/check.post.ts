// VD2: a video's state, read from Stream while it has not settled. K10 asks every five seconds.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { noInput } from '../../../../../../inputs'
import { checkVideo } from '../../../../../../videos'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id')],
  rateLimit: 'default',
  input: noInput,
}, async (event, { record, unit }) => checkVideo(unit.view(), record!.id, getRouterParam(event, 'video')!))
