// Passes sold: passes bought in a sale, on the day each was issued, less any made void.
import { defineMeasure } from '#kit'
import { ABILITY } from '../../measures'
import { countPassesSold, PASS_SALE_KEYS, PASS_TYPE } from '../../pass-measures'

export default defineMeasure({ label: 'box-office.measures.passes-sold', unit: 'count', combine: 'sum', by: PASS_SALE_KEYS, filters: [PASS_TYPE], ability: ABILITY, read: countPassesSold })
