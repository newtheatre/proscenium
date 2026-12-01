// Complimentary tickets: valid tickets on a complimentary ticket type, less a pass's entries (Pass entries).
import { sql } from 'drizzle-orm'
import { defineMeasure } from '#kit'
import { ABILITY, COMPLIMENTARY, countTickets, PASS_ENTRY, TICKET_FILTERS, TICKET_KEYS } from '../../measures'

export default defineMeasure({
  label: 'box-office.measures.tickets-comp',
  unit: 'count',
  combine: 'sum',
  by: TICKET_KEYS,
  filters: TICKET_FILTERS,
  ability: ABILITY,
  read: query => countTickets(query, { where: sql`${COMPLIMENTARY} AND NOT ${PASS_ENTRY}`, uses: ['line'] }),
})
