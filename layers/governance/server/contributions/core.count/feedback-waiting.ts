// GV-20: "Feedback waiting": new reports, for those who triage them.
import { can } from '#kit'
import type { Actor } from '#kit'
import { feedbackCount } from '../../health'

export default {
  async value(actor: Actor) {
    return (await can(actor, 'governance.feedback.triage')).allowed ? feedbackCount(['new']) : 0
  },
}
