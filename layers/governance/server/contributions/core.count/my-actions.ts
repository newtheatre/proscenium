// Open actions that are the person's or their post's: My account shows Your actions only then.
import type { Actor } from '#kit'
import { countOpenActions } from '../../actions/rows'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' && actor.accountId ? countOpenActions(actor.accountId) : 0
  },
}
