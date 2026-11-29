// A work is titled by itself and sits in its exhibition, so a grant on the production reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ exhibition_id: string, production_id: string, title: string }>('SELECT w.exhibition_id, e.production_id, w.title FROM festival_works w JOIN festival_exhibitions e ON e.id = w.exhibition_id WHERE w.id = ?', id)
    return row ? { title: row.title, to: `/console/programme/productions/${row.production_id}?tab=festival.works`, parent: { type: 'festival.exhibition', id: row.exhibition_id } } : null
  },
}
