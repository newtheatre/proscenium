// The search for companies by name or legal name (core.search-source), answering ids for the resolver:
// what the palette and a company picker use. Merged companies are left out; archived ones come last.
import { getQuery } from 'nuxt/server'
import { all, defineRoute } from '#kit'

const MOST = 20 // not-policy: one page of search results
const LEAST = 2 // not-policy: two letters before a search, as the pickers send

export default defineRoute({ ability: 'companies.company.view', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim().toLowerCase() // not-policy: shape bound
  if (q.length < LEAST) return { ids: [] }
  const like = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`
  const rows = await all<{ id: string }>(`SELECT id FROM companies_companies WHERE merged_into_id IS NULL AND (lower(name) LIKE ?1 ESCAPE '\\' OR lower(coalesce(legal_name, '')) LIKE ?1 ESCAPE '\\')
    ORDER BY archived_at IS NOT NULL, lower(name) LIMIT ${MOST}`, like)
  return { ids: rows.map(r => r.id) }
})
