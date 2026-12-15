// The members' home card: coming meetings and open actions together; absent while both are none.
import type { Actor } from '#kit'
import { countOpenActions } from '../../actions/rows'
import { countMyMeetings } from '../../meetings/mine'

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId) return 0
    return await countMyMeetings(actor.accountId) + await countOpenActions(actor.accountId)
  },
}
