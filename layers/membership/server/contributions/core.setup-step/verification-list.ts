// Setup: done once a scheme is open and every open scheme's verifier is set up (ruling 19): a staff
// check or none needs nothing, a list needs its list, a domain check at least one domain.
import { first } from '#kit'

const UNSET = `(s.verifier = 'membership.list' AND NOT EXISTS (SELECT 1 FROM membership_verification_lists l WHERE l.id = json_extract(s.verifier_config, '$.listId')))
  OR (s.verifier = 'membership.email-domain' AND coalesce(json_array_length(s.verifier_config, '$.domains'), 0) = 0)`

export default {
  to: '/admin/modules/membership/schemes',
  required: false,
  order: 41, // not-policy: its place on the checklist
  done: async () => !!await first(`SELECT 1 AS one FROM membership_schemes o WHERE o.state = 'open'
    AND NOT EXISTS (SELECT 1 FROM membership_schemes s WHERE s.state = 'open' AND (${UNSET})) LIMIT 1`),
}
