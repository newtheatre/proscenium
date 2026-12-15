// Tickets reserved: live ticket lines on orders held but not yet confirmed. They are not in Tickets sold.
import { defineMeasure } from '#kit'
import { ABILITY, countLines, TICKET_FILTERS, TICKET_KEYS } from '../../measures'

export default defineMeasure({
  label: 'box-office.measures.tickets-reserved',
  unit: 'count',
  combine: 'sum',
  by: TICKET_KEYS,
  filters: TICKET_FILTERS,
  ability: ABILITY,
  read: query => countLines(query, { orderState: 'reserved' }),
})
