// Money given away: what promotions took off prices, where the item still stands.
import { defineMeasure } from '#kit'
import { ABILITY, KEYS, PROMOTION, sumSavings } from '../../measures'

export default defineMeasure({ label: 'promotions.measures.given', unit: 'money', combine: 'sum', by: KEYS, filters: [PROMOTION], ability: ABILITY, read: query => sumSavings(query, 'given') })
