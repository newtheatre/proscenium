// A list's label is its name; it opens on the list's page in the console.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string }>('SELECT name FROM communications_lists WHERE id = ?', id)
    return row ? { title: row.name, to: `/console/communications/lists/${id}` } : null
  },
}
