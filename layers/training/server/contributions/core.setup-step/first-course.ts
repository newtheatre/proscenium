// Setup: done once a course is live, so people can sign up to it or be signed off on it.
import { first } from '#kit'

export default {
  to: '/console/training/courses',
  required: false,
  order: 90, // not-policy: its place on the checklist
  done: async () => !!await first("SELECT 1 AS one FROM training_courses WHERE status = 'live' LIMIT 1"),
}
