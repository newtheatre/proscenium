// K10's "Add an image": an image uploaded to the course's slot and described, put to use; answers the line to write.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { lessonImageInput } from '../../../../inputs'
import { addLessonImage } from '../../../../lesson-images'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: lessonImageInput,
}, async (_event, { record, input, unit }) => ({ line: await addLessonImage(unit.view(), record!.id, input.fileId) }))
