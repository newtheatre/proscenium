// Setup: done once a verification list exists.
import { first } from '#kit'

export default {
  to: '/admin/modules/membership/lists',
  required: false,
  order: 41, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM membership_verification_lists LIMIT 1'),
}
