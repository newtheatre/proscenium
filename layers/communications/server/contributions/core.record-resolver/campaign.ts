// A campaign's label is its name, under its list when it has one.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string, list_id: string | null }>('SELECT name, list_id FROM communications_campaigns WHERE id = ?', id)
    if (!row) return null
    return { title: row.name, ...(row.list_id ? { parent: { type: 'communications.list', id: row.list_id } } : {}) }
  },
}
