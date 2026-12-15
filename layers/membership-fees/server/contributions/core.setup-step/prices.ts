// Setup: done once a membership price exists.
import { first } from '#kit'

export default {
  to: '/admin/modules/membership/schemes',
  required: false,
  order: 42, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM membership_fees_prices LIMIT 1'),
}
