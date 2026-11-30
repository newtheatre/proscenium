// EL-34: the count behind the home card of the same name; the card is absent while it is nought.
import type { Actor } from '#kit'
import { readyToDeclare } from '../../mine'

export default {
  value: (actor: Actor) => readyToDeclare(actor),
}
