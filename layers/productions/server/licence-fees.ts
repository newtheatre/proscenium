// Fees (part 3, PD-24): what a licence costs, line by line. Productions records agreed terms only;
// Budgets hears each line announced and keys its commitment on the fee's id. Nothing here moves money.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { FEE_KINDS, RETURN_BASES } from '../shared/rights'
import type { FeeRow, LicenceRow } from '../shared/rights'
import { setsFrom } from './patch'

export const feeInput = z.object({
  kind: z.enum(FEE_KINDS.filter(k => k !== 'royalty') as ['deposit', 'advance', 'flat', 'materials-hire', 'other']),
  amountMinor: z.number().int().min(0),
  dueOn: z.iso.date(),
})
export const feePatch = z.object({
  amountMinor: z.number().int().min(0).optional(),
  dueOn: z.iso.date().optional(),
  settledOn: z.iso.date().nullable().optional(),
  withdrawn: z.literal(true).optional(),
})

type Row = Omit<FeeRow, 'estimated' | 'withdrawn'> & { licenceId: string, estimated: number, withdrawnAt: number | null }
const SELECT = `SELECT f.id, f.licence_id AS licenceId, f.kind, f.amount_minor AS amountMinor, f.estimated, f.due_on AS dueOn,
    f.settled_on AS settledOn, f.withdrawn_at AS withdrawnAt FROM productions_licence_fees f`
const shape = ({ estimated, withdrawnAt, licenceId: _l, ...r }: Row): FeeRow => ({ ...r, estimated: !!estimated, withdrawn: withdrawnAt !== null })

/** Every fee line on the production's licences, by licence, in due order. */
export async function feesByLicence(productionId: string): Promise<Map<string, FeeRow[]>> {
  const rows = await all<Row>(`${SELECT} JOIN productions_licences l ON l.id = f.licence_id WHERE l.production_id = ? ORDER BY f.due_on, f.created_at`, productionId)
  const out = new Map<string, FeeRow[]>()
  for (const r of rows) out.set(r.licenceId, [...out.get(r.licenceId) ?? [], shape(r)])
  return out
}

export async function requireFee(id: string, licenceId: string): Promise<FeeRow & { licenceId: string }> {
  const row = await first<Row>(`${SELECT} WHERE f.id = ? AND f.licence_id = ?`, id, licenceId)
  if (!row) refuse('core.not-found', 'There is no such fee on this licence.', { status: 404 })
  return { ...shape(row!), licenceId }
}

type Licence = Pick<LicenceRow, 'id' | 'productionId' | 'currency'>
interface Line { id: string, kind: FeeRow['kind'], amountMinor: number, dueOn: string, estimated: boolean }

export function announceDue(unit: UnitView, licence: Licence, fee: Line): void {
  unit.announce('productions.licence.fee-due', { feeId: fee.id, licenceId: licence.id, productionId: licence.productionId, kind: fee.kind, amountMinor: fee.amountMinor, currency: licence.currency, dueOn: fee.dueOn, estimated: fee.estimated })
}

function insert(unit: UnitView, licence: Licence, line: Omit<Line, 'id'>): string {
  const id = newId('plfe')
  const at = nowMs()
  unit.add({
    sql: 'INSERT INTO productions_licence_fees (id, licence_id, kind, amount_minor, estimated, due_on, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    params: [id, licence.id, line.kind, line.amountMinor, line.estimated ? 1 : 0, line.dueOn, at, at],
  })
  announceDue(unit, licence, { id, ...line })
  return id
}

export function addFee(unit: UnitView, licence: Licence, input: z.infer<typeof feeInput>): string {
  const id = insert(unit, licence, { ...input, estimated: false })
  unit.audit({ action: 'create', record: ['productions.licence', licence.id], detail: { fee: id, kind: input.kind, amountMinor: input.amountMinor } })
  return id
}

/** Granting makes the fee lines (part 3): a flat fee due when the person says; a performance-based one estimated, due with the return. */
export function feesOnGrant(unit: UnitView, licence: LicenceRow, input: { dueOn: string, estimateMinor: number }): void {
  if (licence.feeBasis === 'flat' && licence.flatMinor != null) insert(unit, licence, { kind: 'flat', amountMinor: licence.flatMinor, dueOn: input.dueOn, estimated: false })
  if ((RETURN_BASES as readonly string[]).includes(licence.feeBasis))
    insert(unit, licence, { kind: 'royalty', amountMinor: input.estimateMinor, dueOn: licence.returnDueOn ?? input.dueOn, estimated: true })
}

export async function changeFee(unit: UnitView, licence: Licence, fee: FeeRow, patch: z.infer<typeof feePatch>): Promise<void> {
  if (fee.withdrawn) refuse('productions.fee.withdrawn', 'This fee was withdrawn.', { status: 409 })
  if (patch.withdrawn) return withdrawFees(unit, licence, fee.id)
  if (fee.estimated && patch.amountMinor !== undefined) refuse('productions.fee.estimated', 'An estimated royalty follows the box office until the return is sent.', { status: 409 })
  const { sets, params } = setsFrom(patch, { amountMinor: 'amount_minor', dueOn: 'due_on', settledOn: 'settled_on' })
  if (!sets.length) return
  unit.add({ sql: `UPDATE productions_licence_fees SET ${sets.join(', ')}, updated_at = ? WHERE id = ? AND withdrawn_at IS NULL`, params: [...params, nowMs(), fee.id] }).expect(1)
  unit.audit({ action: 'update', record: ['productions.licence', licence.id], detail: { fee: fee.id, fields: Object.keys(patch) } })
  if (patch.amountMinor !== undefined || patch.dueOn !== undefined)
    announceDue(unit, licence, { id: fee.id, kind: fee.kind, amountMinor: patch.amountMinor ?? fee.amountMinor, dueOn: patch.dueOn ?? fee.dueOn, estimated: fee.estimated })
}

/** One fee, or every unsettled fee on the licence when it is withdrawn; each is announced so Budgets drops it. */
export async function withdrawFees(unit: UnitView, licence: Licence, feeId?: string): Promise<void> {
  const ids = feeId ? [feeId] : (await all<{ id: string }>('SELECT id FROM productions_licence_fees WHERE licence_id = ? AND settled_on IS NULL AND withdrawn_at IS NULL', licence.id)).map(r => r.id)
  const at = nowMs()
  for (const id of ids) {
    unit.add({ sql: 'UPDATE productions_licence_fees SET withdrawn_at = ?, updated_at = ? WHERE id = ? AND withdrawn_at IS NULL', params: [at, at, id] })
    unit.announce('productions.licence.fee-withdrawn', { feeId: id, licenceId: licence.id, productionId: licence.productionId })
  }
  if (ids.length) unit.audit({ action: 'update', record: ['productions.licence', licence.id], detail: { fees: ids, withdrawn: true } })
}
