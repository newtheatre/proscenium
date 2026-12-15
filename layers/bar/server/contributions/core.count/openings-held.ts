// Openings left open that the task could not close, on the console home for whoever may close them.
import { can, type Actor } from '#kit'
import { staleOpenings } from '../../openings'

export default {
  async value(actor: Actor) {
    if (!(await can(actor, 'bar.opening.manage')).allowed) return 0
    return (await staleOpenings()).filter(o => o.held).length
  },
}
