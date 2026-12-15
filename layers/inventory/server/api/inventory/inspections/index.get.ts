// Inspections due (S7, INV-28): what is overdue, failed or due soon in the departments this person
// inspects for, grouped by kind on the screen.
import { all, defineRoute, refuse } from '#kit'
import { dueList } from '../../../inspection-reading'
import { departmentsFor, dueWindow } from '../../../reading'
import type { DueList } from '../../../../shared/inspections'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  const departments = await departmentsFor(actor, 'inventory.inspection.record')
  if (!departments.length) refuse('core.access.denied', 'You do not have permission to do this.', { status: 403, remedy: 'Ask an administrator for this permission.' })
  const window = await dueWindow()
  const kinds = await all<{ id: string, name: string, contractor_allowed: number, certificate: 'none' | 'optional' | 'required' }>('SELECT id, name, contractor_allowed, certificate FROM inventory_inspection_kinds WHERE state = \'active\' ORDER BY sort, lower(name)')
  return {
    ...window,
    dues: await dueList(departments.map(d => d.id), window.dueBy),
    kinds: kinds.map(k => ({ id: k.id, name: k.name, contractorAllowed: !!k.contractor_allowed, certificate: k.certificate })),
  } satisfies DueList
})
