// The command palette's search for bills, by number, supplier or reference (core.search-source), answering ids for the resolver.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchBills } from '../../../search'

export default defineRoute({ ability: 'invoicing.bill.view', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
  return { ids: q ? await searchBills(q) : [] }
})
