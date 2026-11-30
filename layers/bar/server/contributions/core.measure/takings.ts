// Takings: what paid bar sales brought in, less refunds that went through.
import { defineMeasure } from '#kit'
import { FILTERS, KEYS, sumSales } from '../../measures'

export default defineMeasure({
  label: 'bar.measures.takings',
  unit: 'money',
  combine: 'sum',
  by: KEYS,
  filters: FILTERS,
  ability: 'bar.report.view',
  read: query => sumSales(query, 'takings'),
})
