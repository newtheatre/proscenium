// Setup: done once the theatre has a ticket type of its own in use (a new site starts with Full price and Concession).
import { first } from '#kit'

export default {
  to: '/admin/modules/box-office/ticket-types',
  required: false,
  order: 30, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM box_office_ticket_types WHERE active = 1 AND managed_by IS NULL LIMIT 1'),
}
