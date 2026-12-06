// The notes for trainers on a course: for its managers and those who teach it, never for learners.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, refuse } from '#kit'
import { trainerNotesOf } from '../../../../courses'

export default defineRoute({
  ability: 'training.course.view',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record, actor }) => {
  const manages = (await can(actor, 'training.course.manage', record)).allowed
  const teaches = manages || (await can(actor, 'training.session.run', record)).allowed || (await can(actor, 'training.sign-off.record', record)).allowed
  if (!teaches) refuse('core.access.denied', 'Only the course\'s trainers and managers read its notes for trainers.', { status: 403 })
  return { notes: await trainerNotesOf(record!.id), edit: manages }
})
