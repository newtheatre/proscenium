// What was asked of funders, on the day each application was submitted.
import { defineMeasure } from '#kit'
import { GRANT_ABILITY, GRANT_KEYS, grantFigure } from '../../grant-measures'

export default defineMeasure({
  label: 'fundraising.measures.grants-asked',
  unit: 'money',
  combine: 'sum',
  by: GRANT_KEYS,
  ability: GRANT_ABILITY,
  read: query => grantFigure(query, { day: 'submitted_on', states: ['submitted', 'awarded', 'declined', 'withdrawn', 'closed'], value: 'sum(g.asked_minor)', money: true }),
})
