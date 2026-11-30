// An incident's severity, as a report's breakdown and filter (REP-19).
import { SEVERITIES } from '../../db/schema'
import { say } from '../../words'

export default {
  label: 'front-of-house.report-keys.severity',
  async values() {
    return SEVERITIES.map(value => ({ value, label: say(`front-of-house.severities.${value}`) }))
  },
}
