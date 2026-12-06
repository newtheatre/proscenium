// The command palette's search for invoices and credit notes, by number, party or reference (core.search-source), answering ids for the resolver.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchInvoices } from '../../../search'

export default defineRoute({ ability: 'invoicing.invoice.view', rateLimit: 'default' }, async (event) => {
  const q = String(getQuery(event).q ?? '').slice(0, 120).trim() // not-policy: shape bound
  return { ids: q ? await searchInvoices(q) : [] }
})
