// Setup: done once the bar has a price list.
import { first } from '#kit'

export default {
  to: '/admin/modules/bar/outlets#price-lists',
  required: false,
  order: 62, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM bar_price_lists WHERE active = 1 LIMIT 1'),
}
