// Walk-ups: people counted in at timed performances, beside the tickets scanned (BO-74).
import { defineMeasure } from '#kit'
import { ABILITY, countHeadcount, PERFORMANCE_KEYS } from '../../measures'

export default defineMeasure({
  label: 'box-office.measures.walk-ups',
  unit: 'count',
  combine: 'sum',
  by: PERFORMANCE_KEYS,
  ability: ABILITY,
  read: query => countHeadcount(query, { timedOnly: true }),
})
