// S1 Invoices: the list's binding. Search is by number, party or reference, applied by the route.
import { sql } from 'drizzle-orm'
import { defineListSource } from '#kit'
import { invoices } from '../db/schema'
import { invoicesList } from '../../shared/lists'

/** Both lists sort by due date or date of issue, bounded to the deepest a list pages. */
export const DATE_SORTS = {
  due: { columns: ['dueOn'], bounded: 10_000 }, // not-policy: the deepest a list pages
  issued: { columns: ['issueOn'], bounded: 10_000 }, // not-policy: as above
} as const

export default defineListSource(invoicesList, {
  table: invoices,
  filters: {
    state: { column: 'state' },
    production: { where: (id: string) => sql`${invoices.id} IN (SELECT invoice_id FROM invoicing_lines WHERE production_id = ${id})` },
    issued: { column: 'issueOn' },
  },
  sorts: DATE_SORTS,
  search: { number: false, party: false, issued: false, due: false, total: false, owed: false, state: false },
})
