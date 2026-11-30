// Lapsed: memberships that ran out in the period with no renewal taken up.
import { defineMeasure } from '#kit'
import { FLOW_KEYS, lapsed, SCHEME } from '../../measures'

export default defineMeasure({ label: 'membership.measures.lapsed', unit: 'count', combine: 'sum', by: FLOW_KEYS, filters: [SCHEME], ability: 'membership.membership.view', read: lapsed })
