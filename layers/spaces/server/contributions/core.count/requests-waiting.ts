// Requests this person may decide, for the console's Requests entry: a series once (A7), their own not at all.
import type { Actor } from '#kit'
import { decisionQueue, requestCount } from '../../decisions'

export default {
  async value(actor: Actor) {
    return requestCount((await decisionQueue(actor)).filter(r => !r.own))
  },
}
