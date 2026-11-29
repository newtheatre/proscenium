// My account shows My works only to an artist with a linked work.
import type { Actor } from '#kit'
import { myWorkCount } from '../../takedown'

export default { value: (actor: Actor) => myWorkCount(actor) }
