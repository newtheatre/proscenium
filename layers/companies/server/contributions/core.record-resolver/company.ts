// A company's name and page, and the companies another module may offer in a picker (current ones,
// by name), so a sponsorship or a grant can name one without importing Companies.
import { all, first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string }>('SELECT name FROM companies_companies WHERE id = ?', id)
    return row ? { title: row.name, to: `/console/companies/${id}` } : null
  },
  choices(limit: number) {
    return all<{ id: string, title: string }>('SELECT id, name AS title FROM companies_companies WHERE archived_at IS NULL ORDER BY lower(name) LIMIT ?', limit)
  },
}
