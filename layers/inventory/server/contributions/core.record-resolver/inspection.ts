// An inspection reads as its kind on its item, under that item, so a grant on the department reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ item_id: string, tag: string, kind: string, done_on: string }>(`SELECT n.item_id, i.tag, k.name AS kind, n.done_on FROM inventory_inspections n
      JOIN inventory_items i ON i.id = n.item_id JOIN inventory_inspection_kinds k ON k.id = n.kind_id WHERE n.id = ?`, id)
    return row ? { title: `${row.kind}: ${row.tag}, ${row.done_on}`, to: `/console/inventory/items/${row.item_id}?tab=inspections`, parent: { type: 'inventory.item', id: row.item_id } } : null
  },
}
