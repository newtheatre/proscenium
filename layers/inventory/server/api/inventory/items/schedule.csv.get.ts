// The insurance schedule as CSV (INV-42, I9): the departments this person may export, or one of them.
// Taking values out in bulk is recorded.
import { setResponseHeader } from 'h3'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { toCsv } from '#modules/core'
import { departmentsFor } from '../../../reading'
import { SCHEDULE_COLUMNS, scheduleRows } from '../../../schedule'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'export',
  input: z.object({ departmentId: z.string().min(1).max(64).optional() }), // not-policy: an id's length
}, async (event, { input, actor, unit }) => {
  const exportable = (await departmentsFor(actor, 'inventory.item.export')).map(d => d.id)
  const ids = input.departmentId ? exportable.filter(id => id === input.departmentId) : exportable
  if (!ids.length) refuse('core.access.denied', 'You do not have permission to do this.', { status: 403, remedy: 'Ask an administrator for this permission.' })
  const rows = await scheduleRows(ids)
  unit.audit({ action: 'export', ability: 'inventory.item.export', detail: { items: rows.length, departments: ids.length } })
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', 'attachment; filename="inventory-schedule.csv"')
  return toCsv(rows, SCHEDULE_COLUMNS)
})
