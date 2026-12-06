// The command palette's search for claims, by number or title (core.search-source), answering ids for the resolver.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchClaims } from '../../../search'

export default defineRoute({ ability: 'budgets.claim.view-all', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
  return { ids: q ? await searchClaims(q) : [] }
})
