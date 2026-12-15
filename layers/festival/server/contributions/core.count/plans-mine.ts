// My account shows My plan only to someone with a plan in a festival.
import type { Actor } from '#kit'
import { myPlanCount } from '../../plan'

export default { value: (actor: Actor) => myPlanCount(actor) }
