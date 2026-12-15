// GV-16: the production's readiness asks for each required kind of document, such as a risk assessment.
import { requiredLine } from '../../register/attached'

export default {
  record: 'core.production',
  ability: 'core.production.view',
  order: 60, // not-policy: the line's place in the list
  check: (recordId: string) => requiredLine('core.production', recordId),
}
