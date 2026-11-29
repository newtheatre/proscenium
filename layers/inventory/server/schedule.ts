// The insurance schedule (INV-42, I9): every item still on the books in the departments a person may
// export, with what an insurer asks for: where it is kept, who owns it, its value and its next inspection.
import { all } from '#kit'

export const SCHEDULE_COLUMNS = [
  { key: 'tag', label: 'Tag' },
  { key: 'name', label: 'Item' },
  { key: 'department', label: 'Department' },
  { key: 'category', label: 'Category' },
  { key: 'quantity', label: 'Quantity' },
  { key: 'state', label: 'State' },
  { key: 'condition', label: 'Condition' },
  { key: 'homeLocation', label: 'Kept at' },
  { key: 'venue', label: 'Venue' },
  { key: 'location', label: 'Now at' },
  { key: 'make', label: 'Make' },
  { key: 'model', label: 'Model' },
  { key: 'serialNumber', label: 'Serial number' },
  { key: 'acquiredOn', label: 'Acquired' },
  { key: 'ownership', label: 'Ownership' },
  { key: 'ownerName', label: 'Owner' },
  { key: 'ownerDueBackOn', label: 'Due back to owner' },
  { key: 'replacementValue', label: 'Replacement value' },
  { key: 'currency', label: 'Currency' },
  { key: 'nextInspectionOn', label: 'Next inspection' },
] as const

interface Row { tag: string, name: string, department: string, category: string, quantity: number, state: string, condition: string, home_location: string, venue: string | null, location: string, make: string | null, model: string | null, serial_number: string | null, acquired_on: string | null, ownership: string, owner_name: string | null, owner_due_back_on: string | null, replacement_value: number | null, currency: string, next_due_on: string | null }

/** One row an item, by department and tag; values in units, as a spreadsheet adds them up. */
export async function scheduleRows(departmentIds: string[]): Promise<Record<typeof SCHEDULE_COLUMNS[number]['key'], string | number | null>[]> {
  const rows = await all<Row>(`SELECT i.tag, i.name, d.name AS department, c.name AS category, i.quantity, i.state, i.condition, h.name AS home_location, v.name AS venue,
      l.name AS location, i.make, i.model, i.serial_number, i.acquired_on, i.ownership, i.owner_name, i.owner_due_back_on, i.replacement_value, i.currency,
      (SELECT min(u.next_due_on) FROM inventory_inspection_dues u WHERE u.item_id = i.id AND u.applies = 1) AS next_due_on
    FROM inventory_items i JOIN inventory_categories c ON c.id = i.category_id JOIN inventory_departments d ON d.id = c.department_id
    JOIN inventory_locations h ON h.id = i.home_location_id LEFT JOIN core_venues v ON v.id = h.venue_id
    JOIN inventory_locations l ON l.id = coalesce(i.current_location_id, i.home_location_id)
    WHERE i.state <> 'disposed' AND c.department_id IN (SELECT value FROM json_each(?))
    ORDER BY d.sort, lower(d.name), i.tag`, JSON.stringify(departmentIds))
  return rows.map(r => ({
    tag: r.tag, name: r.name, department: r.department, category: r.category, quantity: r.quantity, state: r.state, condition: r.condition,
    homeLocation: r.home_location, venue: r.venue, location: r.location, make: r.make, model: r.model, serialNumber: r.serial_number, acquiredOn: r.acquired_on,
    ownership: r.ownership, ownerName: r.owner_name, ownerDueBackOn: r.owner_due_back_on,
    replacementValue: r.replacement_value === null ? null : (r.replacement_value / 100).toFixed(2), // not-policy: minor units to units; every currency held here has two decimals
    currency: r.currency, nextInspectionOn: r.next_due_on,
  }))
}
