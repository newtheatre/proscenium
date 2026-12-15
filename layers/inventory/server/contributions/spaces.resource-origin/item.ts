// B2, INV-40: an item described to Spaces, and its free predicate for every confirming booking:
// active, lendable, not blocked by an overdue inspection today, and held by no promised or out line.
import { sql, type SQL } from 'drizzle-orm'
import { all, nowMs } from '#kit'
import { operatingDayOf } from '#modules/core'
import { heldSql } from '../../promise'

interface Row { id: string, tag: string, name: string, venue_id: string | null, refs: string, usable: number }

// K1: the department's, the category's and the item's requirements together.
const DESCRIBE = `SELECT i.id, i.tag, i.name, h.venue_id, json_array(json(d.requirements), json(c.requirements), json(i.requirements)) AS refs,
    (i.state = 'active' AND i.lendable = 1) AS usable
  FROM inventory_items i JOIN inventory_categories c ON c.id = i.category_id JOIN inventory_departments d ON d.id = c.department_id
  LEFT JOIN inventory_locations h ON h.id = i.home_location_id WHERE i.id IN (SELECT value FROM json_each(?))`

export default {
  recordType: 'inventory.item',
  async describe(ids: string[]) {
    const rows = await all<Row>(DESCRIBE, JSON.stringify(ids))
    return rows.map(r => ({ id: r.id, name: `${r.tag} ${r.name}`, homeVenueId: r.venue_id, requirements: [...new Set((JSON.parse(r.refs) as string[][]).flat())], usable: !!r.usable }))
  },
  async freePredicate(itemId: string) {
    const at = nowMs()
    const today = await operatingDayOf(at)
    return (from: number | SQL, to: number | SQL): SQL => sql`EXISTS (SELECT 1 FROM inventory_items i WHERE i.id = ${itemId} AND i.state = 'active' AND i.lendable = 1)
      AND NOT EXISTS (SELECT 1 FROM inventory_inspection_dues u JOIN inventory_inspection_kinds k ON k.id = u.kind_id
        WHERE u.item_id = ${itemId} AND u.applies = 1 AND k.blocks_when_overdue = 1 AND k.state = 'active' AND u.next_due_on IS NOT NULL AND u.next_due_on < ${today})
      AND ${heldSql(itemId, { from, to, startDay: today }, { loanId: '' }, at)} = 0`
  },
}
