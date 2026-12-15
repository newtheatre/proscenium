// Setup: done once the bar has a product on sale.
import { first } from '#kit'

export default {
  to: '/admin/modules/bar/products',
  required: true,
  order: 60, // not-policy: its place on the checklist
  done: async () => !!await first('SELECT 1 AS one FROM bar_products WHERE active = 1 LIMIT 1'),
}
