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
    total: { label: 'Total', card: true, figure: true },
    owed: { label: 'Outstanding', figure: true },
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

/** S3 Bills: suppliers' bills and credit notes. `waiting` is narrowed by the route to bills the viewer did not log (I-10). */
export const billsList = defineList('invoicing.bills', {
  filters: {
    state: {
      kind: 'choices',
      label: 'State',
      options: [
        { value: 'draft', label: 'Draft' },
        { value: 'submitted', label: 'Waiting for approval' },
        { value: 'open', label: 'To pay' },
        { value: 'closed', label: 'Paid' },
      ],
    },
    waiting: { kind: 'yes-no', label: 'Waiting for my approval' },
    production: { kind: 'lookup', label: 'Production', lookup: { search: '/api/invoicing/productions/lookup', resolve: '/api/invoicing/productions/lookup' } },
    issued: { kind: 'dates', label: 'Dated', presets: [{ value: '30d', label: 'Last 30 days' }, { value: '90d', label: 'Last 90 days' }] },
  },
  sorts: {
    due: { label: 'Due', type: 'date', natural: 'asc' },
    issued: { label: 'Dated', type: 'date', natural: 'desc' },
  },
  columns: {
    number: { label: 'Number', always: true },
    supplier: { label: 'Supplier', card: true },
    issued: { label: 'Dated', sort: 'issued' },
    due: { label: 'Due', sort: 'due', card: true },
    total: { label: 'Total', card: true, figure: true },
    owed: { label: 'Outstanding', figure: true },
    state: { label: 'State', card: true },
  },
  views: {
    current: { label: 'Not yet paid', filters: { state: 'draft,submitted,open' } },
    waiting: { label: 'Waiting for my approval', filters: { waiting: 'yes' } },
    settled: { label: 'Paid', filters: { state: 'closed' } },
    all: { label: 'All' },
  },
  defaultView: 'current',
  defaultSort: { key: 'due', order: 'asc' },
})
