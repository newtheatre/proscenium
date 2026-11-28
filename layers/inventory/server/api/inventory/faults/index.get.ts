// The repair queue (S8, INV-37): open faults in the departments this person looks after, unsafe first.
import { defineRoute, refuse } from '#kit'
import { openFaults } from '../../../fault-reading'
import { departmentsFor } from '../../../reading'
import type { FaultList } from '../../../../shared/faults'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  const departments = await departmentsFor(actor, 'inventory.fault.manage')
  if (!departments.length) refuse('core.access.denied', 'You do not have permission to do this.', { status: 403, remedy: 'Ask an administrator for this permission.' })
  return { departments, faults: await openFaults(departments.map(d => d.id)) } satisfies FaultList
})
