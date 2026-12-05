// Borrow kit's catalogue as rows (S12): alike items (the same name in the same category) share one row
// with how many are free, so a member asks for "four shackles" rather than choosing four tags.
import type { CatalogueDepartment, CatalogueItem } from '../../shared/borrowing'

export interface CatalogueRow { key: string, name: string, category: string, photo: string | null, items: CatalogueItem[], available: number | null }
export interface CatalogueGroup { id: string, department: string, guidance: string | null, contact: string | null, rows: CatalogueRow[] }

export const rowKey = (i: CatalogueItem) => i.tracking === 'counted' ? i.id : `${i.departmentId}|${i.category}|${i.name}`

// How many a row can lend over the dates asked about: free items, or a counted item's free quantity.
function availableOf(items: CatalogueItem[]): number | null {
  if (items[0]?.available === null) return null
  return items[0]?.tracking === 'counted' ? items[0].available : items.filter(i => (i.available ?? 0) > 0).length
}

export function toGroups(items: CatalogueItem[], departments: CatalogueDepartment[]): CatalogueGroup[] {
  const groups = new Map<string, CatalogueGroup>()
  const rows = new Map<string, CatalogueRow>()
  for (const i of items) {
    const about = departments.find(d => d.id === i.departmentId)
    const group = groups.get(i.departmentId) ?? { id: i.departmentId, department: i.department, guidance: about?.guidance ?? null, contact: about?.contact ?? null, rows: [] }
    groups.set(i.departmentId, group)
    const key = rowKey(i)
    const row = rows.get(key)
    if (row) {
      row.items.push(i)
      row.photo = row.photo ?? i.photo
      continue
    }
    const made: CatalogueRow = { key, name: i.name, category: i.category, photo: i.photo, items: [i], available: null }
    rows.set(key, made)
    group.rows.push(made)
  }
  for (const row of rows.values()) row.available = availableOf(row.items)
  return [...groups.values()]
}
