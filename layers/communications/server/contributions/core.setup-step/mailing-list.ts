// Setup: done once there is a mailing list people can join, with the consent wording they agree to.
import { first } from '#kit'

export default {
  to: '/console/communications/lists',
  required: false,
  order: 90, // not-policy: its place on the checklist
  done: async () => !!await first(`SELECT 1 AS one FROM communications_lists l WHERE l.state = 'active' AND l.basis = 'consent' AND l.join_mode = 'open'
    AND EXISTS (SELECT 1 FROM communications_consent_wordings w WHERE w.list_id = l.id) LIMIT 1`),
}
