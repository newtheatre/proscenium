// A rehearsal report is named for its call and opens with that call in the planner.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ call_id: string, title: string | null, kind: string, slug: string }>(`SELECT r.call_id, c.title, t.label AS kind, p.slug FROM rehearsals_reports r
      JOIN rehearsals_calls c ON c.id = r.call_id JOIN core_terms t ON t.id = c.kind_term_id JOIN core_productions p ON p.id = c.production_id WHERE r.id = ?`, id)
    return row ? { title: `Report: ${row.title ?? row.kind}`, to: `/members/productions/${row.slug}?tab=rehearsals.rehearsals&call=${row.call_id}`, parent: { type: 'rehearsals.call', id: row.call_id } } : null
  },
}
