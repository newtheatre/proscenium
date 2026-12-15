// R2: on Mondays each department's inspectors hear, once, what is overdue and what falls due within
// inventory.inspections.remind-before. A department with nothing due hears nothing.
import { all, type UnitView } from '#kit'
import { holdersOf, notify, type NotifyRecipient } from '#modules/core'
import { dueCounts } from './inspection-reading'
import { dayText } from './messages'
import { dueWindow } from './reading'

export async function remindInspections(unit: UnitView): Promise<number> {
  const { today, dueBy } = await dueWindow()
  const departments = await all<{ id: string, name: string }>('SELECT id, name FROM inventory_departments WHERE state = \'active\' ORDER BY id')
  const by = await dayText(dueBy)
  const to: NotifyRecipient[] = []
  let sent = 0
  for (const d of departments) {
    const counts = await dueCounts(d.id, today, dueBy)
    if (!counts.overdue && !counts.due) continue
    const inspectors = await holdersOf('inventory.inspection.record', ['inventory.department', d.id])
    if (!inspectors.length) continue
    const variables = { department: d.name, overdue: String(counts.overdue), due: String(counts.due), by }
    for (const accountId of inspectors) to.push({ accountId, variables, dedupeKey: `inspections:${d.id}:${today}`, subject: ['inventory.department', d.id] })
    sent++
  }
  if (to.length) await notify(unit, 'inventory.inspections-due', { to })
  return sent
}
