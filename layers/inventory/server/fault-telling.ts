// What a reported fault tells whom (part 5): holders of inventory.fault.manage on its department.
import { first, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'

export async function faultReported(unit: UnitView, faultId: string, eventId: string): Promise<void> {
  const f = await first<{ tag: string, name: string, department: string, state: string, unsafe: number }>(`SELECT i.tag, i.name, d.name AS department, f.state, f.takes_out_of_service AS unsafe
    FROM inventory_faults f JOIN inventory_items i ON i.id = f.item_id JOIN inventory_categories c ON c.id = i.category_id JOIN inventory_departments d ON d.id = c.department_id WHERE f.id = ?`, faultId)
  if (!f || f.state !== 'open') return
  const to = await holdersOf('inventory.fault.manage', ['inventory.fault', faultId])
  if (!to.length) return
  await notify(unit, 'inventory.fault-reported', {
    to, dedupeKey: `fault:${faultId}:${eventId}`, subject: ['inventory.fault', faultId],
    variables: { item: `${f.tag} ${f.name}`, department: f.department, safety: f.unsafe ? 'It is out of service until it is repaired.' : 'It can still be used.', fault: faultId },
  })
}
