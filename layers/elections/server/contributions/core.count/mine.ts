// Screen 11: whether My account shows Your elections: the person has stood, voted, or may vote or stand now.
import type { Actor } from '#kit'
import { openElectionsFor, votedIn } from '../../mine'
import { countNominationsFor } from '../../nominations'

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId) return 0
    const [stood, voted, open] = await Promise.all([countNominationsFor(actor.accountId), votedIn(actor.accountId), openElectionsFor(actor.accountId)])
    return stood + voted.length + open.length
  },
}
