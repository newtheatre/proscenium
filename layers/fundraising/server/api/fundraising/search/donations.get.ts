// The command palette's search for gifts, by reference or donor (core.search-source), answering ids for the resolver.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchDonations } from '../../../search'

export default defineRoute({ ability: 'fundraising.donation.view', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
  return { ids: q ? await searchDonations(q) : [] }
})
