// Replaces a course's notes for trainers (how to run it). Not versioned with the steps.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { saveTrainerNotes } from '../../../../courses'
import { trainerNotesInput } from '../../../../inputs'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: trainerNotesInput,
}, async (_event, { input, record, unit }) => {
  await saveTrainerNotes(unit.view(), record!.id, input.notes)
  return { courseId: record!.id }
})
