// How many open requests still ask the person for their availability: the members' home card and the menu's count.
import type { Actor } from '#kit'
import { waitingCount } from '../../requests'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' && actor.accountId ? await waitingCount(actor.accountId) : 0
  },
}
