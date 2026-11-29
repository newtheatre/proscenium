// What is due (S7, R2), what a scan finds in a session (INV-29) and an item's results (N9).
import { all, first, refuse } from '#kit'
import { fileUrl } from '#modules/core'
import type { DueRow, InspectionRow, SessionItem } from '../shared/inspections'

// An applying due on an item still here; a fail leaves no date and means retest now.
const DUES = `SELECT u.item_id, i.tag, i.name, d.name AS department, c.department_id, u.kind_id, k.name AS kind, u.next_due_on,
    coalesce(n.result = 'fail', 0) AS failed, k.blocks_when_overdue AS blocks
  FROM inventory_inspection_dues u JOIN inventory_items i ON i.id = u.item_id JOIN inventory_categories c ON c.id = i.category_id
  JOIN inventory_departments d ON d.id = c.department_id JOIN inventory_inspection_kinds k ON k.id = u.kind_id
  LEFT JOIN inventory_inspections n ON n.id = u.last_inspection_id
  WHERE u.applies = 1 AND i.state IN ('active', 'out-of-service') AND k.state = 'active'`

interface DueSqlRow { item_id: string, tag: string, name: string, department: string, department_id: string, kind_id: string, kind: string, next_due_on: string | null, failed: number, blocks: number }

const toDue = (r: DueSqlRow): DueRow => ({
  itemId: r.item_id, tag: r.tag, name: r.name, department: r.department, kindId: r.kind_id, kind: r.kind, nextDueOn: r.next_due_on, failed: !!r.failed, blocks: !!r.blocks,
})

/** Everything due by `dueBy` or failed, in these departments, grouped by kind and oldest first. */
export async function dueList(departmentIds: string[], dueBy: string): Promise<DueRow[]> {
  const rows = await all<DueSqlRow>(`${DUES} AND c.department_id IN (SELECT value FROM json_each(?)) AND (u.next_due_on <= ? OR n.result = 'fail')
    ORDER BY lower(k.name), u.kind_id, u.next_due_on IS NOT NULL, u.next_due_on, i.tag`, JSON.stringify(departmentIds), dueBy)
  return rows.map(toDue)
}

/** R2: one department's counts for the weekly digest. */
export async function dueCounts(departmentId: string, today: string, dueBy: string): Promise<{ overdue: number, due: number }> {
  const row = await first<{ overdue: number, due: number }>(`SELECT sum(x.next_due_on IS NULL OR x.next_due_on < ?) AS overdue, sum(x.next_due_on >= ?) AS due
    FROM (${DUES} AND c.department_id = ? AND (u.next_due_on <= ? OR n.result = 'fail')) x`, today, today, departmentId, dueBy)
  return { overdue: row?.overdue ?? 0, due: row?.due ?? 0 }
}

// A label's QR code holds the item's address; a typed tag is the tag.
const ADDRESS = /\/console\/inventory\/items\/([\w-]+)\/?$/
export const labelledId = (code: string): string => ADDRESS.exec(code.trim())?.[1] ?? ''

/** A scan in a session: the item with this tag or label and its due for the session's kind. */
export async function sessionItem(code: string, kindId: string): Promise<Omit<SessionItem, 'needs' | 'canOverride'> & { refs: string[] }> {
  const typed = code.trim()
  const r = await first<{ item_id: string, tag: string, name: string, next_due_on: string | null, result: SessionItem['lastResult'], applies: number | null, refs: string | null }>(
    `SELECT i.id AS item_id, i.tag, i.name, u.next_due_on, n.result, u.applies, k.inspector_requirements AS refs FROM inventory_items i
      LEFT JOIN inventory_inspection_dues u ON u.item_id = i.id AND u.kind_id = ? LEFT JOIN inventory_inspections n ON n.id = u.last_inspection_id
      LEFT JOIN inventory_inspection_kinds k ON k.id = u.kind_id
      WHERE (i.id = ? OR lower(i.tag) = lower(?)) AND i.state IN ('active', 'out-of-service') LIMIT 1`, kindId, labelledId(typed), typed)
  if (!r) return refuse('inventory.item.no-tag', 'No item has that tag.', { status: 404, remedy: 'Check the tag and try again.' })
  if (r.applies === null) refuse('inventory.inspection.not-due', `${r.tag} does not take this kind of inspection.`, { status: 409 })
  if (!r.applies) refuse('inventory.inspection.excused', `${r.tag} is excused from this kind of inspection.`, { status: 409 })
  return { itemId: r.item_id, tag: r.tag, name: r.name, nextDueOn: r.next_due_on, lastResult: r.result, refs: JSON.parse(r.refs ?? '[]') as string[] }
}

export const CERTIFICATE_SLOT = 'inventory.inspection-certificate'

/** Every result for an item, newest first, each saying whether a later one corrected it. */
export async function itemInspections(itemId: string): Promise<InspectionRow[]> {
  const rows = await all<{ id: string, kind_id: string, kind: string, done_on: string, result: InspectionRow['result'], readings: string | null, contractor: string | null, next_due_on: string | null, superseded: number, supersedes_id: string | null, file_id: string | null, file_name: string | null }>(
    `SELECT n.id, n.kind_id, k.name AS kind, n.done_on, n.result, n.readings, n.contractor, n.next_due_on, n.supersedes_id,
        EXISTS (SELECT 1 FROM inventory_inspections s WHERE s.supersedes_id = n.id) AS superseded, f.id AS file_id, f.original_name AS file_name
      FROM inventory_inspections n JOIN inventory_inspection_kinds k ON k.id = n.kind_id
      LEFT JOIN core_files f ON f.owner_type = 'inventory.inspection' AND f.owner_id = n.id AND f.slot = ? AND f.state = 'ready'
      WHERE n.item_id = ?
      ORDER BY n.done_on DESC, n.created_at DESC, n.id DESC LIMIT 100`, CERTIFICATE_SLOT, itemId) // not-policy: the page shows the latest hundred
  return rows.map(r => ({
    id: r.id, kindId: r.kind_id, kind: r.kind, doneOn: r.done_on, result: r.result, readings: r.readings, contractor: r.contractor,
    nextDueOn: r.next_due_on, superseded: !!r.superseded, supersedesId: r.supersedes_id,
    certificate: r.file_id ? { url: fileUrl(r.file_id), name: r.file_name } : null,
  }))
}
