// REP-19: Places taken by someone who did not come.
import { defineMeasure } from '#kit'
import { readShifts, SHIFT_KEYS } from '../../measures'

export default defineMeasure({
  label: 'front-of-house.measures.no-shows',
  unit: 'count',
  combine: 'sum',
  by: SHIFT_KEYS,
  filters: ['front-of-house.duty'],
  ability: 'front-of-house.shift.view',
  read: q => readShifts(q, 'noShows'),
})
