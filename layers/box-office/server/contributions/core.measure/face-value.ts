// Face value: the prices of the tickets on confirmed orders. Complimentary tickets add nothing to it.
import { sql } from 'drizzle-orm'
import { defineMeasure } from '#kit'
import { ABILITY, COMPLIMENTARY, countLines, TICKET_FILTERS, TICKET_KEYS } from '../../measures'

export default defineMeasure({
  label: 'box-office.measures.face-value',
  unit: 'money',
  combine: 'sum',
  by: TICKET_KEYS,
  filters: TICKET_FILTERS,
  ability: ABILITY,
  read: query => countLines(query, { orderState: 'confirmed', where: sql`NOT ${COMPLIMENTARY}`, value: sql`coalesce(sum(l.amount_minor), 0)`, money: true }),
})
