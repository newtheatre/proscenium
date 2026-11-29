// What funders awarded, on the day each decided; not yet received (M7).
import { defineMeasure } from '#kit'
import { GRANT_ABILITY, GRANT_KEYS, grantFigure } from '../../grant-measures'

export default defineMeasure({
  label: 'fundraising.measures.grants-awarded',
  unit: 'money',
  combine: 'sum',
  by: GRANT_KEYS,
  ability: GRANT_ABILITY,
  read: query => grantFigure(query, { day: 'decided_on', states: ['awarded', 'closed'], value: 'sum(g.awarded_minor)', money: true }),
})
