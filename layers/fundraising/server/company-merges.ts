// E3: a company merge repoints Fundraising's gifts, sponsorships and grant funders to the company kept,
// names as they were; its undo moves back exactly the rows it moved, as Companies' own undo does (G5).
import { nowMs } from '#kit'
import type { UnitView } from '#kit'
import type { MOVED_KINDS } from './db/company-moves'

export interface CompanyMerged { mergeId: string, survivorId: string, mergedId: string, undone: boolean }

const HOLDERS: Record<typeof MOVED_KINDS[number], { table: string, column: string }> = {
  donation: { table: 'fundraising_donations', column: 'company_id' },
  sponsorship: { table: 'fundraising_sponsorships', column: 'company_id' },
  grant: { table: 'fundraising_grant_applications', column: 'funder_company_id' },
}
const MOVED = 'SELECT row_id FROM fundraising_company_moves WHERE merge_id = ? AND kind = ?'

export function companyMerged(unit: UnitView, e: CompanyMerged): void {
  const at = nowMs()
  const [from, to] = e.undone ? [e.survivorId, e.mergedId] : [e.mergedId, e.survivorId]
  for (const [kind, { table, column }] of Object.entries(HOLDERS)) {
    if (!e.undone) {
      unit.add({ sql: `INSERT OR IGNORE INTO fundraising_company_moves (merge_id, kind, row_id, created_at) SELECT ?, ?, id, ? FROM ${table} WHERE ${column} = ?`, params: [e.mergeId, kind, at, from] })
    }
    unit.add({ sql: `UPDATE ${table} SET ${column} = ?, updated_at = ? WHERE id IN (${MOVED}) AND ${column} = ?`, params: [to, at, e.mergeId, kind, from] })
  }
  if (e.undone) unit.add({ sql: 'DELETE FROM fundraising_company_moves WHERE merge_id = ?', params: [e.mergeId] })
  unit.audit({ action: 'update', record: ['companies.company', e.survivorId], detail: { mergeId: e.mergeId, undone: e.undone, fundraisingRepointed: true } })
}
