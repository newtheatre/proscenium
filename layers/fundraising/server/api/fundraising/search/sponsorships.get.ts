// The command palette's search for sponsorships, by sponsor (core.search-source), answering ids for the resolver.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchSponsorships } from '../../../search'

export default defineRoute({ ability: 'fundraising.sponsorship.view', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
  return { ids: q ? await searchSponsorships(q) : [] }
})
