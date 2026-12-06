// Asks for a course that has no session planned (M3); the person is told when the next is published.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { askForCourse } from '../../../../requests'

export default defineRoute({
  ability: 'training.place.book',
  record: event => ['training.course', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
  idempotent: true,
}, async (_event, { record, unit, actor }) => {
  await askForCourse(unit.view(), actor, record!.id)
  return { courseId: record!.id }
})
