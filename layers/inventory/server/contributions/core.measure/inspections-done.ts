// Inspections done in the period.
import { defineMeasure } from '#kit'
import { countDone } from '../../measures'

export default defineMeasure({
  label: 'inventory.measures.inspections-done',
  unit: 'count',
  combine: 'sum',
  by: ['inventory.inspection-kind', 'month'],
  ability: 'inventory.item.view',
  read: countDone,
})
