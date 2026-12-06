// Replaces the courses to take first, in order. Advisory: nothing is refused for want of them.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { courseOrRefuse } from '../../../../courses'
import { saveFirstCourses } from '../../../../first'
import { firstCoursesInput } from '../../../../inputs'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: firstCoursesInput,
}, async (_event, { input, record, unit }) => {
  await courseOrRefuse(record!.id)
  saveFirstCourses(unit.view(), record!.id, input.courseIds)
  return { courseId: record!.id }
})
