// An election's title and its console page.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string }>('SELECT title FROM elections_elections WHERE id = ?', id)
    return row ? { title: row.title, to: `/console/elections/${id}` } : null
  },
}
