// A register document reads as its title, with its page on the console.
import { all, first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string }>('SELECT title FROM governance_documents WHERE id = ?', id)
    return row ? { title: row.title, to: `/console/governance/documents/${id}` } : null
  },
  async choices(limit: number) {
    return all<{ id: string, title: string }>('SELECT id, title FROM governance_documents WHERE retired_at IS NULL ORDER BY lower(title) LIMIT ?', limit)
  },
}
