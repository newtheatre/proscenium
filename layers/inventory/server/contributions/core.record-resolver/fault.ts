// A fault reads as its item, under that item, so a grant on the department reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ item_id: string, tag: string, name: string }>('SELECT f.item_id, i.tag, i.name FROM inventory_faults f JOIN inventory_items i ON i.id = f.item_id WHERE f.id = ?', id)
    return row ? { title: `Fault: ${row.tag} ${row.name}`, to: `/console/inventory/faults/${id}`, parent: { type: 'inventory.item', id: row.item_id } } : null
  },
}
