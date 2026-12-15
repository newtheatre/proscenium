// Setup: done once the bar has an outlet to sell from.
import { first } from '#kit'

export default {
  to: '/admin/modules/bar/outlets',
  required: true,
  order: 61, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM bar_outlets WHERE active = 1 LIMIT 1'),
}
