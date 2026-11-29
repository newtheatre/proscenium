// Stars: performances starred in festival plans, a sign of interest beside the door's counts (AT-2).
import { defineMeasure } from '#kit'
import { ABILITY, countStars, STAR_KEYS } from '../../measures'

export default defineMeasure({
  label: 'festival.measures.stars',
  unit: 'count',
  combine: 'sum',
  by: STAR_KEYS,
  ability: ABILITY,
  read: query => countStars(query),
})
