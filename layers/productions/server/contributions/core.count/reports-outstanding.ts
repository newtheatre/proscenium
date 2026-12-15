// A count for Productions' home cards; see server/console-counts.ts.
import type { Actor } from '#kit'
import { reportsOutstanding } from '../../console-counts'

export default { value: (actor: Actor) => reportsOutstanding(actor) }
