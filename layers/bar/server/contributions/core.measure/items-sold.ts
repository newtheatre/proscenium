// Items sold: how many drinks and snacks paid sales took, less any refunded.
import { defineMeasure } from '#kit'
import { FILTERS, KEYS, sumSales } from '../../measures'

export default defineMeasure({
  label: 'bar.measures.items-sold',
  unit: 'count',
  combine: 'sum',
  by: KEYS,
  filters: FILTERS,
  ability: 'bar.report.view',
  read: query => sumSales(query, 'items'),
})
