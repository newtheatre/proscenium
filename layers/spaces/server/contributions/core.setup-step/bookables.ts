// Setup: done once a space can be booked.
import { first } from '#kit'

export default {
  to: '/admin/modules/spaces/bookables',
  required: false,
  order: 70, // not-policy: its place on the checklist
  done: async () => !!await first("SELECT 1 AS one FROM spaces_bookables WHERE state = 'active' LIMIT 1"),
}
