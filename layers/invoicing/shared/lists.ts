// Invoicing's lists (part 5, S1): what a person can filter, sort and search by. The source in
// server/lists binds each key to the table; search is applied by the route.
import { defineList } from '#kit/list-declaration'

/** S1 Invoices: invoices out, not credit notes. Drafts have no due date, so they sort first. */
export const invoicesList = defineList('invoicing.invoices', {
  filters: {
    state: {
      kind: 'choices',
      label: 'State',
      options: [
        { value: 'draft', label: 'Draft' },
        { value: 'open', label: 'Owed' },
        { value: 'closed', label: 'Settled' },
      ],
    },
    production: { kind: 'lookup', label: 'Production', lookup: { search: '/api/invoicing/productions/lookup', resolve: '/api/invoicing/productions/lookup' } },
    issued: { kind: 'dates', label: 'Issued', presets: [{ value: '30d', label: 'Last 30 days' }, { value: '90d', label: 'Last 90 days' }] },
  },
  sorts: {
    due: { label: 'Due', type: 'date', natural: 'asc' },
    issued: { label: 'Issued', type: 'date', natural: 'desc' },
  },
  columns: {
    number: { label: 'Number', always: true },
    party: { label: 'Party', card: true },
    issued: { label: 'Issued', sort: 'issued' },
    due: { label: 'Due', sort: 'due', card: true },
    total: { label: 'Total', card: true },
    owed: { label: 'Outstanding' },
    state: { label: 'State', card: true },
  },
  views: {
    current: { label: 'Drafts and owed', filters: { state: 'draft,open' } },
    settled: { label: 'Settled', filters: { state: 'closed' } },
    all: { label: 'All' },
  },
  defaultView: 'current',
  defaultSort: { key: 'due', order: 'asc' },
})
