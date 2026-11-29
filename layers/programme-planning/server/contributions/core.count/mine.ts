// How many entries the person asking has applied for: My account shows My entries only to them.
import type { Actor } from '#kit'
import { myEntryCount } from '../../mine'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' && actor.accountId ? myEntryCount(actor.accountId) : 0
  },
}
