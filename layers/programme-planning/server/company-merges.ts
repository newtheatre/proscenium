// Companies' G5: a company merge repoints the entries naming the merged company to the one kept; its
// undo moves back exactly the entries it moved.
import { nowMs } from '#kit'
import type { UnitView } from '#kit'

export interface CompanyMerged { mergeId: string, survivorId: string, mergedId: string, undone: boolean }

const MOVED = 'SELECT entry_id FROM programme_planning_company_moves WHERE merge_id = ?'

export function companyMerged(unit: UnitView, e: CompanyMerged): void {
  const at = nowMs()
  const [from, to] = e.undone ? [e.survivorId, e.mergedId] : [e.mergedId, e.survivorId]
  if (!e.undone)
    unit.add({ sql: 'INSERT OR IGNORE INTO programme_planning_company_moves (merge_id, entry_id, created_at) SELECT ?, id, ? FROM programme_planning_entries WHERE company_id = ?', params: [e.mergeId, at, from] })
  unit.add({ sql: `UPDATE programme_planning_entries SET company_id = ?, updated_at = ? WHERE id IN (${MOVED}) AND company_id = ?`, params: [to, at, e.mergeId, from] })
  if (e.undone) unit.add({ sql: 'DELETE FROM programme_planning_company_moves WHERE merge_id = ?', params: [e.mergeId] })
  unit.audit({ action: 'update', record: ['companies.company', e.survivorId], detail: { mergeId: e.mergeId, undone: e.undone, entriesRepointed: true } })
}
