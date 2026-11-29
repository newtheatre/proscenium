// A count for Productions' home cards; see server/console-counts.ts.
import type { Actor } from '#kit'
import { overdueTasks } from '../../console-counts'

export default { value: (actor: Actor) => overdueTasks(actor) }
