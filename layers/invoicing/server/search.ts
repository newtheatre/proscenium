// The command palette's searches (core.search-source, spec 05): invoices and bills by number, party name
// and reference, console only, answering ids for the record resolver to show.
import { all } from '#kit'

const MOST = 20 // not-policy: one page of palette results
const MATCH = "(lower(coalesce(number, '')) LIKE ?2 OR lower(bill_to_name) LIKE ?2 OR lower(reference) LIKE ?2)"
const find = async (direction: 'out' | 'in', q: string) =>
  (await all<{ id: string }>(`SELECT id FROM invoicing_invoices WHERE direction = ?1 AND ${MATCH} ORDER BY created_at DESC LIMIT ${MOST}`, direction, `%${q.toLowerCase()}%`)).map(r => r.id)

export const searchInvoices = (q: string) => find('out', q)
export const searchBills = (q: string) => find('in', q)
