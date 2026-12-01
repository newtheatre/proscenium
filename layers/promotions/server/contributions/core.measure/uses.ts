// Promotion uses: each saving's uses (a unit, or one a sale) where its item still stands.
import { defineMeasure } from '#kit'
import { ABILITY, KEYS, PROMOTION, sumSavings } from '../../measures'

export default defineMeasure({ label: 'promotions.measures.uses', unit: 'count', combine: 'sum', by: KEYS, filters: [PROMOTION], ability: ABILITY, read: query => sumSavings(query, 'uses') })
