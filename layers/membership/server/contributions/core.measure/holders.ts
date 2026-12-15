// Holders: people with a membership on the period's last day, or each month's (a level, never added up).
import { defineMeasure } from '#kit'
import { holders, SCHEME } from '../../measures'

export default defineMeasure({ label: 'membership.measures.holders', unit: 'count', combine: 'level', by: ['month', SCHEME], filters: [SCHEME], ability: 'membership.membership.view', read: holders })
