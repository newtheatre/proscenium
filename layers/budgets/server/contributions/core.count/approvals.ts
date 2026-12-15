// How many requests and claims wait on the person, beside Approvals: on budgets they hold, or every
// one for the treasurer. The entry is hideEmpty, so it shows only while something waits.
import type { Actor } from '#kit'
import { requestsFor } from '../../requests'
import { claimsFor } from '../../claim-decisions'

export default {
  async value(actor: Actor) {
    return (await requestsFor(actor)).length + (await claimsFor(actor)).length
  },
}
