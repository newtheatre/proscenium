// Inspections overdue, failed or due soon, on the home card: what the Inspections list shows.
import type { Actor } from '#kit'
import { inspectionsDueSoon } from '../../counting'

export default { value: (actor: Actor) => inspectionsDueSoon(actor) }
