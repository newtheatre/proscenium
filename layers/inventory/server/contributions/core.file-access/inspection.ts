// Inspection certificates (N5): seen by whoever sees the item's department.
import { can } from '#kit'
import type { FileAccess } from '#modules/core'

export default {
  canRead: async (actor, record) => (await can(actor, 'inventory.item.view', ['inventory.inspection', record.id])).allowed,
} satisfies FileAccess
