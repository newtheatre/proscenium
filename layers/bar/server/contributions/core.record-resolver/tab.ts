// A bar tab's title: the name it runs under, and the outlet a floating tab belongs to.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ holder_name: string | null, outlet_id: string | null }>('SELECT holder_name, outlet_id FROM bar_tabs WHERE id = ?', id)
    return row ? { title: row.holder_name ?? id, ...(row.outlet_id ? { parent: { type: 'bar.outlet', id: row.outlet_id } } : {}) } : null
  },
}
