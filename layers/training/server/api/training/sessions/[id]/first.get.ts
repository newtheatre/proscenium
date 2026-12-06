// For the register (M8): the course's courses to take first, and who with a place lacks which.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, refuse } from '#kit'
import { firstCoursesFor, heldAmong } from '../../../../first'
import { placesOf, sessionOrRefuse } from '../../../../sessions'

export default defineRoute({
  ability: 'training.course.view',
  record: event => ['training.session', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record, actor }) => {
  const runs = (await can(actor, 'training.session.run', record)).allowed || (await can(actor, 'training.session.manage', record)).allowed
  if (!runs) refuse('core.access.denied', 'Only those who run this session see its register.', { status: 403 })
  const session = await sessionOrRefuse(record!.id)
  const courses = await firstCoursesFor(session.courseId, undefined)
  const places = (await placesOf(session.id)).filter(p => p.state !== 'waiting')
  const held = await heldAmong(places.map(p => p.accountId), courses.map(c => c.id))
  const missing = places
    .map(p => ({ placeId: p.id, name: p.name, courseIds: courses.filter(c => !held.get(p.accountId)?.has(c.id)).map(c => c.id) }))
    .filter(m => m.courseIds.length)
  return { courses: courses.map(({ held: _, ...c }) => c), missing }
})
