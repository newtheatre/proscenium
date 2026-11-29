// How many open report actions the person's departments have (R2): the members' home card shows while there are any.
import type { Actor } from '#kit'
import { openActions } from '../../actions'

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId) return 0
    return (await openActions(actor.accountId)).length
  },
}
