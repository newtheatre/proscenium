// Overdue actions in the bodies whose meetings the reader manages: the console's home says so.
import type { Actor } from '#kit'
import { countOverdueManaged } from '../../actions/rows'

export default {
  async value(actor: Actor) {
    return actor.kind === 'person' ? countOverdueManaged(actor) : 0
  },
}
