// An incident or a near miss, as a report's breakdown and filter (REP-19).
import { INCIDENT_KINDS } from '../../db/schema'
import { say } from '../../words'

export default {
  label: 'front-of-house.report-keys.incident-kind',
  async values() {
    return INCIDENT_KINDS.map(value => ({ value, label: say(`front-of-house.incident-kinds.${value}`) }))
  },
}
