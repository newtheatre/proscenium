// The search for companies by name or legal name (core.search-source), answering ids for the resolver:
// what the palette and a company picker use. Merged companies are left out; archived ones come last.
import { getQuery } from 'h3'
import { all, defineRoute } from '#kit'

const MOST = 20 // not-policy: one page of search results

export default defineRoute({ ability: 'companies.company.view', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim().toLowerCase() // not-policy: shape bound
  if (!q) return { ids: [] }
  const rows = await all<{ id: string }>(`SELECT id FROM companies_companies WHERE merged_into_id IS NULL AND (lower(name) LIKE ?1 OR lower(coalesce(legal_name, '')) LIKE ?1)
    ORDER BY archived_at IS NOT NULL, lower(name) LIMIT ${MOST}`, `%${q}%`)
  return { ids: rows.map(r => r.id) }
})
