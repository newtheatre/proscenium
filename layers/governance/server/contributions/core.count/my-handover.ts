// GV-20: "Your handover": packs waiting on the person, to write or to receive.
import type { Actor } from '#kit'
import { handoversFor } from '../../health'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' && actor.accountId ? handoversFor(actor.accountId) : 0
  },
}
