// What invoices out past their due day are still owed, as it stood on a day (spec 05).
import { defineMeasure } from '#kit'
import { owed } from '../../measures'

export default defineMeasure({
  label: 'invoicing.measures.overdue',
  unit: 'money',
  combine: 'level',
  by: ['month', 'invoicing.party-kind'],
  ability: 'invoicing.invoice.view',
  read: query => owed(query, true),
})
