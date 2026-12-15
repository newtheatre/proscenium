// An exhibition is its production's works list; its parent is the production, so a grant there reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ production_id: string, title: string }>('SELECT e.production_id, p.title FROM festival_exhibitions e JOIN core_productions p ON p.id = e.production_id WHERE e.id = ?', id)
    return row ? { title: row.title, to: `/console/programme/productions/${row.production_id}?tab=festival.works`, parent: { type: 'core.production', id: row.production_id } } : null
  },
}
