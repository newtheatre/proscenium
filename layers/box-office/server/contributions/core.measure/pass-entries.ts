// Pass entries: valid tickets that are a pass's entry to a performance.
import { defineMeasure } from '#kit'
import { ABILITY } from '../../measures'
import { countPassEntries, PASS_ENTRY_KEYS, PASS_TYPE } from '../../pass-measures'

export default defineMeasure({ label: 'box-office.measures.pass-entries', unit: 'count', combine: 'sum', by: PASS_ENTRY_KEYS, filters: [PASS_TYPE], ability: ABILITY, read: countPassEntries })
