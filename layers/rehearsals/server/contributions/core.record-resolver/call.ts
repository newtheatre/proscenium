// A rehearsal call is named by its title, else its kind; Spaces' booking page links here as "managed by".
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string | null, kind: string, slug: string, schedule_id: string }>(`SELECT c.title, t.label AS kind, p.slug, c.schedule_id
      FROM rehearsals_calls c JOIN core_terms t ON t.id = c.kind_term_id JOIN core_productions p ON p.id = c.production_id WHERE c.id = ?`, id)
    return row ? { title: row.title ?? row.kind, to: `/members/productions/${row.slug}?tab=rehearsals.rehearsals&call=${id}`, parent: { type: 'rehearsals.schedule', id: row.schedule_id } } : null
  },
}
