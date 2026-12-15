// Inspections falling due in the period, from today on.
import { defineMeasure } from '#kit'
import { countDue } from '../../measures'

export default defineMeasure({
  label: 'inventory.measures.inspections-due',
  unit: 'count',
  combine: 'level',
  by: ['inventory.inspection-kind', 'inventory.department'],
  ability: 'inventory.item.view',
  read: countDue,
})
