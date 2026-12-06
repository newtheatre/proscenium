// The command palette's search for budgets, by name (core.search-source), answering ids for the resolver.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchBudgets } from '../../../search'

export default defineRoute({ ability: 'budgets.budget.view', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
  return { ids: q ? await searchBudgets(q) : [] }
})
