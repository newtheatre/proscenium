// Setup: done once a kit department exists.
import { first } from '#kit'

export default {
  to: '/admin/modules/inventory/departments',
  required: true,
  order: 80, // not-policy: its place on the checklist
  done: async () => !!await first("SELECT 1 AS one FROM inventory_departments WHERE state = 'active' LIMIT 1"),
}
