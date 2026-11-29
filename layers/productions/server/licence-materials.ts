// Materials (PD-25): hired scripts and scores, with when they came and when they go back. Their due-back
// dates join the production's schedule; any deposit is shown, and the money is Budgets'.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import type { MaterialRow } from '../shared/rights'
import { setsFrom } from './patch'

const date = z.iso.date().nullable().optional()
export const materialInput = z.object({
  description: z.string().trim().min(1).max(120), // not-policy: a column bound, not a rule
  quantity: z.number().int().min(1).default(1),
  receivedOn: date,
  dueBackOn: date,
  returnedOn: date,
  depositMinor: z.number().int().min(0).nullable().optional(),
})
export const materialPatch = materialInput.partial()

type Row = MaterialRow & { licenceId: string }
const SELECT = `SELECT m.id, m.licence_id AS licenceId, m.description, m.quantity, m.received_on AS receivedOn, m.due_back_on AS dueBackOn,
    m.returned_on AS returnedOn, m.deposit_minor AS depositMinor FROM productions_licence_materials m`

export async function materialsByLicence(productionId: string): Promise<Map<string, MaterialRow[]>> {
  const rows = await all<Row>(`${SELECT} JOIN productions_licences l ON l.id = m.licence_id WHERE l.production_id = ? ORDER BY m.created_at`, productionId)
  const out = new Map<string, MaterialRow[]>()
  for (const { licenceId, ...r } of rows) out.set(licenceId, [...out.get(licenceId) ?? [], r])
  return out
}

export async function requireMaterial(id: string, licenceId: string): Promise<MaterialRow> {
  const row = await first<Row>(`${SELECT} WHERE m.id = ? AND m.licence_id = ?`, id, licenceId)
  if (!row) refuse('core.not-found', 'There is no such item on this licence.', { status: 404 })
  return row!
}

const COLUMNS = { description: 'description', quantity: 'quantity', receivedOn: 'received_on', dueBackOn: 'due_back_on', returnedOn: 'returned_on', depositMinor: 'deposit_minor' } as const

export function addMaterial(unit: UnitView, licenceId: string, input: z.infer<typeof materialInput>): string {
  const id = newId('plmt')
  const at = nowMs()
  const { sets, params } = setsFrom(input, COLUMNS)
  const columns = sets.map(s => s.slice(0, s.indexOf(' ')))
  unit.add({
    sql: `INSERT INTO productions_licence_materials (id, licence_id, created_at, updated_at${columns.map(c => `, ${c}`).join('')}) VALUES (?, ?, ?, ?${columns.map(() => ', ?').join('')})`,
    params: [id, licenceId, at, at, ...params],
  })
  unit.audit({ action: 'create', record: ['productions.licence', licenceId], detail: { material: id } })
  return id
}

export function changeMaterial(unit: UnitView, licenceId: string, material: MaterialRow, patch: z.infer<typeof materialPatch>): void {
  const { sets, params } = setsFrom(patch, COLUMNS)
  if (!sets.length) return
  unit.add({ sql: `UPDATE productions_licence_materials SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, params: [...params, nowMs(), material.id] }).expect(1)
  unit.audit({ action: 'update', record: ['productions.licence', licenceId], detail: { material: material.id, fields: Object.keys(patch) } })
}

export function removeMaterial(unit: UnitView, licenceId: string, material: MaterialRow): void {
  unit.add({ sql: 'DELETE FROM productions_licence_materials WHERE id = ?', params: [material.id] }).expect(1)
  unit.audit({ action: 'delete', record: ['productions.licence', licenceId], detail: { material: material.id } })
}
