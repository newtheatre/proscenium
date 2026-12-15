// A body's name and its settings on the console's Committee screen; the choices a fact may be pinned to.
import { all, first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string }>('SELECT name FROM governance_bodies WHERE id = ?', id)
    return row ? { title: row.name, to: `/console/governance?body=${encodeURIComponent(id)}` } : null
  },
  async choices(limit: number) {
    return all<{ id: string, title: string }>('SELECT id, name AS title FROM governance_bodies WHERE archived_at IS NULL ORDER BY sort_order, lower(name) LIMIT ?', limit)
  },
}
