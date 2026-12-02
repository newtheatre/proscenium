// S3 Bills: the list's binding. Search is by number or supplier, and "waiting for my approval"
// leaves out the viewer's own bills; the route applies both.
import { sql } from 'drizzle-orm'
import { defineListSource } from '#kit'
import { invoices } from '../db/schema'
import { billsList } from '../../shared/lists'
import { DATE_SORTS } from './invoices'

export default defineListSource(billsList, {
  table: invoices,
  filters: {
    state: { column: 'state' },
    waiting: { where: (yes: boolean) => yes ? sql`${invoices.state} = 'submitted'` : sql`${invoices.state} <> 'submitted'` },
    production: { where: (id: string) => sql`${invoices.id} IN (SELECT invoice_id FROM invoicing_lines WHERE production_id = ${id})` },
    issued: { column: 'issueOn' },
  },
  sorts: DATE_SORTS,
  search: { number: false, supplier: false, issued: false, due: false, total: false, owed: false, state: false },
})
