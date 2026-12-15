// Time booked: the minutes Confirmed and completed bookings hold each room in the period.
import { defineMeasure } from '#kit'
import { ROOM_FILTERS, ROOM_KEYS, roomMinutes } from '../../measures'

export default defineMeasure({ label: 'spaces.measures.time-booked', unit: 'minutes', combine: 'sum', by: ROOM_KEYS, filters: ROOM_FILTERS, ability: 'spaces.report.view', read: query => roomMinutes(query, 'booked') })
