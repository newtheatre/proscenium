// Joiners: first memberships that started in the period; a renewal is not a join.
import { defineMeasure } from '#kit'
import { FLOW_KEYS, SCHEME, started } from '../../measures'

export default defineMeasure({ label: 'membership.measures.joiners', unit: 'count', combine: 'sum', by: FLOW_KEYS, filters: [SCHEME], ability: 'membership.membership.view', read: query => started(query, false) })
