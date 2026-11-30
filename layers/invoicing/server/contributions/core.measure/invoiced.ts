// What was invoiced and billed, less credit notes, net of VAT (spec 05).
import { defineMeasure } from '#kit'
import { invoiced } from '../../measures'

export default defineMeasure({
  label: 'invoicing.measures.invoiced',
  unit: 'money',
  combine: 'sum',
  by: ['month', 'production', 'invoicing.direction'],
  ability: 'invoicing.invoice.view',
  read: invoiced,
})
