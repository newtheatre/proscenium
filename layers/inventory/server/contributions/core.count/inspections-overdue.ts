// Inspections overdue or failed, beside Inspections.
import type { Actor } from '#kit'
import { inspectionsOverdue } from '../../counting'

export default { value: (actor: Actor) => inspectionsOverdue(actor) }
