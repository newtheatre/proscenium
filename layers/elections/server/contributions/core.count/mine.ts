// Screen 11: how many nominations the person asking has made; My account shows Your elections only then.
import type { Actor } from '#kit'
import { countNominationsFor } from '../../nominations'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' && actor.accountId ? countNominationsFor(actor.accountId) : 0
  },
}
