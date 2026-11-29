// Counted in: people counted in with the door counter, ticketed or not (BO-74).
import { defineMeasure } from '#kit'
import { ABILITY, countHeadcount, PERFORMANCE_KEYS } from '../../measures'

export default defineMeasure({
  label: 'box-office.measures.headcount-in',
  unit: 'count',
  combine: 'sum',
  by: PERFORMANCE_KEYS,
  ability: ABILITY,
  read: query => countHeadcount(query),
})
