// REP-19: People who worked a shift, each once.
import { defineMeasure } from '#kit'
import { readVolunteers, SHIFT_KEYS } from '../../measures'

export default defineMeasure({
  label: 'front-of-house.measures.volunteers',
  unit: 'count',
  combine: 'distinct',
  by: SHIFT_KEYS,
  filters: ['front-of-house.duty'],
  ability: 'front-of-house.shift.view',
  read: readVolunteers,
})
