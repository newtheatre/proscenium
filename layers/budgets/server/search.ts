// The command palette's searches (core.search-source, spec 05): claims by number and title, budgets by
// name, answering ids for the record resolvers to show.
import { all } from '#kit'

const MOST = 20 // not-policy: one page of palette results
const ids = async (sql: string, q: string) => (await all<{ id: string }>(`${sql} LIMIT ${MOST}`, `%${q.toLowerCase()}%`)).map(r => r.id)

export const searchClaims = (q: string) => ids("SELECT id FROM budgets_claims WHERE state <> 'draft' AND (lower(coalesce(number, '')) LIKE ?1 OR lower(title) LIKE ?1) ORDER BY created_at DESC", q)
export const searchBudgets = (q: string) => ids('SELECT id FROM budgets_budgets WHERE lower(name) LIKE ?1 ORDER BY created_at DESC', q)
