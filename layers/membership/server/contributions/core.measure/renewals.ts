// Renewals: memberships that started in the period by renewing an earlier one.
import { defineMeasure } from '#kit'
import { FLOW_KEYS, SCHEME, started } from '../../measures'

export default defineMeasure({ label: 'membership.measures.renewals', unit: 'count', combine: 'sum', by: FLOW_KEYS, filters: [SCHEME], ability: 'membership.membership.view', read: query => started(query, true) })
