// A stock item's title: its name, opening the levels list found by it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string }>('SELECT name FROM bar_stock_items WHERE id = ?', id)
    return row ? { title: row.name, to: `/console/bar/stock?q=${encodeURIComponent(row.name)}` } : null
  },
}
