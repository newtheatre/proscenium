// Fault photos (part 4): seen by whoever sees the item's department, never by the reporter alone.
import { can } from '#kit'
import type { FileAccess } from '#modules/core'

export default {
  canRead: async (actor, record) => (await can(actor, 'inventory.item.view', ['inventory.fault', record.id])).allowed,
} satisfies FileAccess
