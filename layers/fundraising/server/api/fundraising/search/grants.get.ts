// The command palette's search for grant applications, by title or funder (core.search-source), answering ids for the resolver.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchGrants } from '../../../search'

export default defineRoute({ ability: 'fundraising.grant.view', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
  return { ids: q ? await searchGrants(q) : [] }
})
