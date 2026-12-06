// The command palette's search for campaigns, by title (core.search-source), answering ids for the resolver.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchCampaigns } from '../../../search'

export default defineRoute({ ability: 'fundraising.campaign.manage', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
  return { ids: q ? await searchCampaigns(q) : [] }
})
