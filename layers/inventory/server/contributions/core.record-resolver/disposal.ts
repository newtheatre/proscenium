// A disposal reads as its item, under that item, so a grant on the department reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ item_id: string, tag: string, name: string }>('SELECT d.item_id, i.tag, i.name FROM inventory_disposals d JOIN inventory_items i ON i.id = d.item_id WHERE d.id = ?', id)
    return row ? { title: `Disposal: ${row.tag} ${row.name}`, to: `/console/inventory/items/${row.item_id}`, parent: { type: 'inventory.item', id: row.item_id } } : null
  },
}
