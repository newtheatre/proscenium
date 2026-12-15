// Applications won over those decided, by count.
import { defineMeasure } from '#kit'
import { GRANT_ABILITY, GRANT_KEYS } from '../../grant-measures'

export default defineMeasure({
  label: 'fundraising.measures.grant-success-rate',
  unit: 'percent',
  combine: 'sum',
  by: GRANT_KEYS,
  ability: GRANT_ABILITY,
  ratio: { of: 'fundraising.grants-won', over: 'fundraising.grants-decided' },
})
