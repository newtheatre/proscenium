// Inspections overdue today, failed ones waiting for a retest among them.
import { defineMeasure } from '#kit'
import { countOverdue } from '../../measures'

export default defineMeasure({
  label: 'inventory.measures.inspections-overdue',
  unit: 'count',
  combine: 'level',
  by: ['inventory.inspection-kind', 'inventory.department'],
  ability: 'inventory.item.view',
  read: countOverdue,
})
