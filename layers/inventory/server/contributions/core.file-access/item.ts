// An item's files (INV-10): whoever sees its department reads both; a borrower sees the photos of
// lendable kit, for the members' catalogue (S12), and never its manuals or receipts.
import { can, first } from '#kit'
import type { FileAccess } from '#modules/core'
import { ITEM_FILE_SLOTS } from '../../../shared/item-files'

export default {
  async canRead(actor, record, file) {
    if ((await can(actor, 'inventory.item.view', ['inventory.item', record.id])).allowed) return true
    if (file.slot !== ITEM_FILE_SLOTS.photo || !(await can(actor, 'inventory.catalogue.browse')).allowed) return false
    return !!await first('SELECT 1 FROM inventory_items WHERE id = ? AND lendable = 1 AND state = \'active\'', record.id)
  },
} satisfies FileAccess
