// Whether the members' home card has anything to say: the person's lapsed or ending training, places,
// courses part-way through and evidence turned down, as M1's cards count them.
import type { Actor } from '#kit'
import { myTraining } from '../../learner'

const NEWS = ['lapsed', 'expiring', 'ends-early']

export default {
  async value(actor: Actor) {
    if (!actor.accountId) return 0
    const mine = await myTraining(actor.accountId)
    return mine.records.filter(r => NEWS.includes(r.myStatus)).length + mine.places.length + mine.inProgress.length + mine.notApproved.length
  },
}
