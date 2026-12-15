// Setup: done once a booking purpose is in use.
import { first } from '#kit'

export default {
  to: '/admin/modules/spaces/purposes',
  required: false,
  order: 71, // not-policy: its place on the checklist
  done: async () => !!await first("SELECT 1 AS one FROM spaces_purposes WHERE state = 'active' LIMIT 1"),
}
