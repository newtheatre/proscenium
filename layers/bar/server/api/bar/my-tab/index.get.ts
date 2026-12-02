// "My bar tab" (S18): the holder's own staff tab, its sales and the self-service outlets. It follows the
// fact bar.tab-holder, so someone whose role has ended still sees what they owe (ruling 17).
import { z } from 'zod'
import { can, defineRoute, fact, refuse } from '#kit'
import { myTab } from '../../../self-service'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default', input: z.object({}).strict() }, async (_event, { actor }) => {
  if (!(await can(actor, 'bar.tab.hold')).allowed && !await fact('bar.tab-holder', actor)) refuse('core.access.denied', 'You do not have a bar tab.', { status: 403 }) // not-policy: HTTP status
  return await myTab(actor)
})
