// Setup: done once a kit store exists.
import { first } from '#kit'

export default {
  to: '/admin/modules/inventory/locations',
  required: true,
  order: 81, // not-policy: its place on the checklist
  done: async () => !!await first("SELECT 1 AS one FROM inventory_locations WHERE state = 'active' LIMIT 1"),
}
