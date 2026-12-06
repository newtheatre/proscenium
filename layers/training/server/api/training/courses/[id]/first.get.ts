// The courses to take first before this one, for the console (K2): every one, drafts included.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { firstCoursesOf } from '../../../../first'

export default defineRoute({
  ability: 'training.course.view',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record, actor }) => {
  const edit = (await can(actor, 'training.course.manage', record)).allowed
  const courses = await firstCoursesOf(record!.id)
  return { courses: edit ? courses : courses.filter(c => c.status !== 'unpublished'), edit }
})
