// Applications a funder said yes to, on the day each decided.
import { defineMeasure } from '#kit'
import { GRANT_ABILITY, GRANT_KEYS, grantFigure } from '../../grant-measures'

export default defineMeasure({
  label: 'fundraising.measures.grants-won',
  unit: 'count',
  combine: 'sum',
  by: GRANT_KEYS,
  ability: GRANT_ABILITY,
  read: query => grantFigure(query, { day: 'decided_on', states: ['awarded', 'closed'], value: 'count(*)', money: false }),
})
