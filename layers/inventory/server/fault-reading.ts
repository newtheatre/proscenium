// What the faults screens read (S8, INV-36, INV-37): the repair queue, one fault with its photos, an
// item's faults, and the item a report is about.
import { all, first, refuse } from '#kit'
import { fileUrl } from '#modules/core'
import type { FaultPage, FaultRow, ReportedItem } from '../shared/faults'
import { labelledId } from './inspection-reading'

export const PHOTO_SLOT = 'inventory.fault-photo'

const FAULTS = `SELECT f.id, f.item_id, i.tag, i.name, c.department_id, d.name AS department, f.state, f.takes_out_of_service AS unsafe, f.description, f.source, f.created_at
  FROM inventory_faults f JOIN inventory_items i ON i.id = f.item_id JOIN inventory_categories c ON c.id = i.category_id JOIN inventory_departments d ON d.id = c.department_id`

interface Row { id: string, item_id: string, tag: string, name: string, department_id: string, department: string, state: FaultRow['state'], unsafe: number, description: string, source: FaultRow['source'], created_at: number }

const toRow = (r: Row): FaultRow => ({
  id: r.id, itemId: r.item_id, tag: r.tag, name: r.name, departmentId: r.department_id, department: r.department, state: r.state,
  unsafe: !!r.unsafe, description: r.description, source: r.source, reportedAt: r.created_at,
})

/** S8: open faults in these departments, unsafe first, then oldest first. */
export async function openFaults(departmentIds: string[]): Promise<FaultRow[]> {
  const rows = await all<Row>(`${FAULTS} WHERE f.state = 'open' AND c.department_id IN (SELECT value FROM json_each(?))
    ORDER BY f.takes_out_of_service DESC, f.created_at, f.id`, JSON.stringify(departmentIds))
  return rows.map(toRow)
}

/** An item's faults, newest first, for its page. */
export async function itemFaults(itemId: string): Promise<FaultRow[]> {
  const rows = await all<Row>(`${FAULTS} WHERE f.item_id = ? ORDER BY f.state = 'open' DESC, f.created_at DESC, f.id DESC LIMIT 50`, itemId) // not-policy: the page shows the latest fifty
  return rows.map(toRow)
}

const NAME = (column: string) => `(SELECT CASE WHEN a.anonymised_at IS NULL THEN a.name END FROM core_accounts a WHERE a.id = f.${column})`

export async function faultPage(id: string): Promise<FaultPage> {
  const r = await first<Row & { resolution: string | null, reporter: string | null, closer: string | null, closed_at: number | null, loan_id: string | null, inspection_id: string | null, production_id: string | null, production: string | null, item_state: string }>(
    `${FAULTS.replace('SELECT ', `SELECT f.resolution, ${NAME('reported_by')} AS reporter, ${NAME('closed_by')} AS closer, f.closed_at, f.loan_id, f.inspection_id, f.production_id,
      (SELECT p.title FROM core_productions p WHERE p.id = f.production_id) AS production, i.state AS item_state, `)} WHERE f.id = ?`, id)
  if (!r) return refuse('inventory.fault.not-found', 'There is no such fault.', { status: 404 })
  const photos = await all<{ id: string, original_name: string | null }>(`SELECT id, original_name FROM core_files WHERE owner_type = 'inventory.fault' AND owner_id = ? AND slot = ? AND state = 'ready'
    ORDER BY created_at, id`, id, PHOTO_SLOT)
  return {
    fault: {
      ...toRow(r), resolution: r.resolution, reporter: r.reporter, closer: r.closer, closedAt: r.closed_at, loanId: r.loan_id, inspectionId: r.inspection_id,
      productionId: r.production_id, production: r.production, itemState: r.item_state,
    },
    photos: photos.map(p => ({ id: p.id, url: fileUrl(p.id), name: p.original_name })),
  }
}

/** The item a report is about, by tag, label or id; anyone who may report finds any item still here. */
export async function reportedItem(code: string): Promise<ReportedItem> {
  const typed = code.trim()
  const r = await first<{ id: string, tag: string, name: string, department: string, state: string }>(`SELECT i.id, i.tag, i.name, d.name AS department, i.state FROM inventory_items i
    JOIN inventory_categories c ON c.id = i.category_id JOIN inventory_departments d ON d.id = c.department_id
    WHERE (i.id = ? OR lower(i.tag) = lower(?)) AND i.state <> 'disposed' LIMIT 1`, labelledId(typed) || typed, typed)
  if (!r) return refuse('inventory.item.no-tag', 'No item has that tag.', { status: 404, remedy: 'Check the tag and try again.' })
  return { itemId: r.id, tag: r.tag, name: r.name, department: r.department, state: r.state }
}

/** Photos of faults whose words retention has erased (R5), for the sweep to remove. */
export async function photosPast(before: number): Promise<string[]> {
  const rows = await all<{ id: string }>(`SELECT p.id FROM core_files p JOIN inventory_faults f ON f.id = p.owner_id
    WHERE p.owner_type = 'inventory.fault' AND p.slot = ? AND p.state IN ('ready', 'pending') AND f.state IN ('repaired', 'written-off') AND f.closed_at < ?`, PHOTO_SLOT, before)
  return rows.map(r => r.id)
}
