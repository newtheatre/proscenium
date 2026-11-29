// GV-20: "Documents due": the person's documents lapsed or within the review warning.
import type { Actor } from '#kit'
import { documentsDueFor } from '../../health'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' && actor.accountId ? documentsDueFor(actor.accountId) : 0
  },
}
