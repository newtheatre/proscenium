// How many terms the person asking has held: My account shows Your posts only to a holder, past or present.
import type { Actor } from '#kit'
import { countMine } from '../../mine'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' && actor.accountId ? countMine(actor.accountId) : 0
  },
}
