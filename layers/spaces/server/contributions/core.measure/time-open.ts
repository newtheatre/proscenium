// Time open: the minutes each bookable room is open in the period, less closures.
import { defineMeasure } from '#kit'
import { ROOM_FILTERS, ROOM_KEYS, roomMinutes } from '../../measures'

export default defineMeasure({ label: 'spaces.measures.time-open', unit: 'minutes', combine: 'sum', by: ROOM_KEYS, filters: ROOM_FILTERS, ability: 'spaces.report.view', read: query => roomMinutes(query, 'open') })
