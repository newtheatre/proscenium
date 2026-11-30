// REP-19: Time worked on shifts, by everyone together.
import { defineMeasure } from '#kit'
import { readShifts, SHIFT_KEYS } from '../../measures'

export default defineMeasure({
  label: 'front-of-house.measures.time-worked',
  unit: 'minutes',
  combine: 'sum',
  by: SHIFT_KEYS,
  filters: ['front-of-house.duty'],
  ability: 'front-of-house.shift.view',
  read: q => readShifts(q, 'minutes'),
})
