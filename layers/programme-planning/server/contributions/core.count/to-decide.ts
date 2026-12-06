// PP-38: how many of the call's proposals the person asking may decide now, for the console home card.
import type { Actor } from '#kit'
import { proposalsToDecide } from '../../to-decide'

export default {
  async value(actor: Actor) {
    return (await proposalsToDecide(actor, { closing: false })).reduce((n, s) => n + s.count, 0)
  },
}
