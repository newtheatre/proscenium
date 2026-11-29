// Inspections due by the end of this month, on the home card.
import type { Actor } from '#kit'
import { inspectionsThisMonth } from '../../counting'

export default { value: (actor: Actor) => inspectionsThisMonth(actor) }
