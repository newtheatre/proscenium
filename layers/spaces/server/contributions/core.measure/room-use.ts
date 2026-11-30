// Room use: time booked over time open, worked out by core group by group.
import { defineMeasure } from '#kit'
import { ROOM_FILTERS, ROOM_KEYS } from '../../measures'

export default defineMeasure({
  label: 'spaces.measures.room-use',
  unit: 'percent',
  combine: 'sum',
  by: ROOM_KEYS,
  filters: ROOM_FILTERS,
  ability: 'spaces.report.view',
  ratio: { of: 'spaces.time-booked', over: 'spaces.time-open' },
})
