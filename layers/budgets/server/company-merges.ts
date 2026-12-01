// Companies G5: a merge moves Budgets' funding awards to the company kept; its undo moves back exactly
// the awards it moved, so one offered to the kept company since stays there.
import { nowMs, type UnitView } from '#kit'

export interface CompanyMerged { mergeId: string, survivorId: string, mergedId: string, undone: boolean }

export function companyMerged(unit: UnitView, e: CompanyMerged): void {
  const at = nowMs()
  const [from, to] = e.undone ? [e.survivorId, e.mergedId] : [e.mergedId, e.survivorId]
  if (!e.undone) {
    unit.add({ sql: 'INSERT OR IGNORE INTO budgets_company_moves (merge_id, award_id, created_at) SELECT ?, id, ? FROM budgets_awards WHERE company_id = ?', params: [e.mergeId, at, from] })
  }
  unit.add({
    sql: 'UPDATE budgets_awards SET company_id = ?, updated_at = ? WHERE id IN (SELECT award_id FROM budgets_company_moves WHERE merge_id = ?) AND company_id = ?',
    params: [to, at, e.mergeId, from],
  })
  if (e.undone) unit.add({ sql: 'DELETE FROM budgets_company_moves WHERE merge_id = ?', params: [e.mergeId] })
  unit.audit({ action: 'update', record: ['companies.company', e.survivorId], detail: { mergeId: e.mergeId, undone: e.undone, budgetsRepointed: true } })
}
