// An incident's category, as a report's breakdown and filter (REP-19, FH-45): retired ones too, since
// an old report may still count incidents in one.
import { listTerms } from '#modules/core'
import { CATEGORIES } from '../../incidents'

export default {
  label: 'front-of-house.report-keys.incident-category',
  async values() {
    return (await listTerms(CATEGORIES, { includeRetired: true })).map(t => ({ value: t.id, label: t.label }))
  },
}
