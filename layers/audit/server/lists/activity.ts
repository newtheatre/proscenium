// The audit log's binding to the unit records. Search is applied by the route, since it reads the
// source and the ability, which are not words a person would type in full.
import { defineListSource } from '#kit'
import { auditUnits } from '#modules/core'
import { activityList } from '../../shared/lists'

export default defineListSource(activityList, {
  table: auditUnits,
  filters: {
    person: { column: 'actorAccountId' },
    module: { column: 'moduleId' },
    source: { column: 'sourceKind' },
    allowed: { column: 'allowedBy' },
    when: { column: 'at' },
  },
  sorts: {
    when: { columns: ['at'], index: 'core_audit_units_at' },
  },
  search: { who: false, what: false, when: false, allowed: false },
})
