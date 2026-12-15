// Show reports submitted: performances in the period whose report is in.
import { defineMeasure } from '#kit'
import { ABILITY, countReports, PERFORMANCE_KEYS } from '../../measures'

export default defineMeasure({ label: 'productions.measures.show-reports-submitted', unit: 'count', combine: 'sum', by: PERFORMANCE_KEYS, ability: ABILITY, read: q => countReports(q, 'submitted') })
