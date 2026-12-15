// PP-09: the theatre's published collections as a forms.source, so a call can ask which a show belongs
// in. Making the entry keeps only those of the plan's season or of no season.
import { all } from '#kit'

const LIMIT = 20 // not-policy: the point's short list

export default {
  key: 'programme-planning.collection',
  label: 'programme-planning.forms.source.collection',
  allowed: async () => true,
  async search(text: string) {
    return all<{ id: string, label: string, detail: string | null }>(`SELECT c.id, c.name AS label, s.name AS detail FROM core_collections c LEFT JOIN core_seasons s ON s.id = c.season_id
      WHERE c.state = 'published' AND c.name LIKE '%' || ?1 || '%' ORDER BY s.starts_on IS NULL, s.starts_on DESC, c.sort, lower(c.name) LIMIT ${LIMIT}`, text.trim().replace(/[%_]/g, ''))
  },
  async labels(ids: string[]) {
    const rows = await all<{ id: string, label: string }>('SELECT id, name AS label FROM core_collections WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids))
    return Object.fromEntries(rows.map(r => [r.id, r.label]))
  },
}
