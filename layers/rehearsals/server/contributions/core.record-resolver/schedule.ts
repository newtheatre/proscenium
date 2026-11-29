// A rehearsal schedule is named for its production and opens the workspace's Rehearsals tab.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string, slug: string, production_id: string }>('SELECT p.title, p.slug, s.production_id FROM rehearsals_schedules s JOIN core_productions p ON p.id = s.production_id WHERE s.id = ?', id)
    return row ? { title: `Rehearsals: ${row.title}`, to: `/members/productions/${row.slug}?tab=rehearsals.rehearsals`, parent: { type: 'core.production', id: row.production_id } } : null
  },
}
