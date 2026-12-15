// Setup: done once a membership scheme is open to join.
import { first } from '#kit'

export default {
  to: '/admin/modules/membership/schemes',
  required: true,
  order: 40, // not-policy: its place on the checklist
  done: async () => !!await first("SELECT 1 AS one FROM membership_schemes WHERE state = 'open' LIMIT 1"),
}
