// R2: on Mondays each department's inspectors hear, once, what is overdue and what falls due within
// inventory.inspections.remind-before. A department with nothing due hears nothing.
import { all, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'
import { dueCounts } from './inspection-reading'
import { dayText } from './messages'
import { dueWindow } from './reading'

export async function remindInspections(unit: UnitView): Promise<number> {
  const { today, dueBy } = await dueWindow()
  const departments = await all<{ id: string, name: string }>('SELECT id, name FROM inventory_departments WHERE state = \'active\' ORDER BY id')
  let sent = 0
  for (const d of departments) {
    const counts = await dueCounts(d.id, today, dueBy)
    if (!counts.overdue && !counts.due) continue
    const to = await holdersOf('inventory.inspection.record', ['inventory.department', d.id])
    if (!to.length) continue
    await notify(unit, 'inventory.inspections-due', {
      to, dedupeKey: `inspections:${d.id}:${today}`, subject: ['inventory.department', d.id],
      variables: { department: d.name, overdue: String(counts.overdue), due: String(counts.due), by: await dayText(dueBy) },
    })
    sent++
  }
  return sent
}
