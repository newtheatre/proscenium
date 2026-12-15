// Items on the books, by department, category or their home store's venue.
import { defineMeasure } from '#kit'
import { countItems } from '../../measures'

export default defineMeasure({
  label: 'inventory.measures.items',
  unit: 'count',
  combine: 'level',
  by: ['inventory.department', 'inventory.category', 'venue'],
  ability: 'inventory.item.view',
  read: countItems,
})
