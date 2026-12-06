// K2's Results tab: each quiz on the live version with its figures and who has used their tries.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { quizResults } from '../../../../quiz-results'

export default defineRoute({
  ability: 'training.course.manage',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => ({ quizzes: await quizResults(record!.id) }))
