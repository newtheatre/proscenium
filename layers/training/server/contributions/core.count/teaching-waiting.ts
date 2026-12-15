// The trainer's members' home card: people part-way through their courses and sessions to mark (M7).
import type { Actor } from '#kit'
import { myTeaching } from '../../teaching'

export default {
  async value(actor: Actor) {
    if (!actor.accountId) return 0
    const teaching = await myTeaching(actor)
    return teaching.partWay.length + teaching.toMark.length
  },
}
