// Show reports late: played performances whose report is still not in past the due period.
import { defineMeasure } from '#kit'
import { ABILITY, countReports, PERFORMANCE_KEYS } from '../../measures'

export default defineMeasure({ label: 'productions.measures.show-reports-late', unit: 'count', combine: 'sum', by: PERFORMANCE_KEYS, ability: ABILITY, read: q => countReports(q, 'late') })
