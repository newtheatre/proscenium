// A campaign's title and its console page; one tied to a show has the production as its parent (part 7).
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string, production_id: string | null }>('SELECT title, production_id FROM fundraising_campaigns WHERE id = ?', id)
    if (!row) return null
    return { title: row.title, to: `/console/fundraising/campaigns/${id}`, ...(row.production_id ? { parent: { type: 'core.production', id: row.production_id } } : {}) }
  },
}
