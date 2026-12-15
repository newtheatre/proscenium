// Coming meetings the person was sent the agenda of: My account shows Your meetings only then.
import type { Actor } from '#kit'
import { countMyMeetings } from '../../meetings/mine'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' && actor.accountId ? countMyMeetings(actor.accountId) : 0
  },
}
