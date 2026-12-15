// Setup: done once there is a live way to take money; a test-mode account alone takes none.
import { first } from '#kit'

export default {
  to: '/admin/modules/payments/providers',
  required: true,
  order: 30, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM payments_provider_accounts WHERE active = 1 AND mode = \'live\' LIMIT 1'),
}
