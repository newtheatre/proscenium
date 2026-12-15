// EL-34: the count behind the members' home card of the same name; the card is absent while it is nought.
import type { Actor } from '#kit'
import { answersWaiting } from '../../mine'

export default {
  value: (actor: Actor) => answersWaiting(actor),
}
