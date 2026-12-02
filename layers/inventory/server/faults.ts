// Faults (F1 to F4, INV-36, INV-37): whoever may report opens one on an item found by its tag, and
// says whether it is unsafe; a department lead repairs it, writes it off or reopens it.
import { sql } from 'drizzle-orm'
import { can, first, newId, nowMs, refuse, type Actor, type UnitView } from '#kit'
import type { CloseInput, CloseResult, ReportInput, ReportResult } from '../shared/faults'
import { restorableSql, stillOut } from './inspections'
import { itemEvent } from './item-events'

interface Fault { id: string, item_id: string, state: string, takes_out: number, item_state: string, reason: string | null, quantity: number, value: number | null, department_id: string }

const MOVED = { code: 'inventory.item.moved', reason: 'Something else has just changed this item.', remedy: 'Look at the item again.' }
const CHANGED = { code: 'inventory.fault.state-changed', reason: 'Someone has just changed this fault.', remedy: 'Look at it again.' }

async function faultOrRefuse(id: string): Promise<Fault> {
  const f = await first<Fault>(`SELECT f.id, f.item_id, f.state, f.takes_out_of_service AS takes_out, i.state AS item_state, i.out_of_service_reason AS reason,
      i.quantity, i.replacement_value AS value, c.department_id
    FROM inventory_faults f JOIN inventory_items i ON i.id = f.item_id JOIN inventory_categories c ON c.id = i.category_id WHERE f.id = ?`, id)
  if (!f) return refuse('inventory.fault.not-found', 'There is no such fault.', { status: 404 })
  return f
}

function mustBeOpen(f: Fault): void {
  if (f.state !== 'open') refuse('inventory.fault.closed', 'This fault is already closed.', { status: 409, remedy: 'Reopen it first.' })
}

/** F1: an unsafe fault takes an item in use out of service, in the same unit. */
function takeOut(unit: UnitView, itemId: string, faultId: string, actorId: string | null): void {
  unit.add(sql`UPDATE inventory_items SET state = 'out-of-service', out_of_service_reason = 'fault', updated_at = ${nowMs()} WHERE id = ${itemId} AND state = 'active'`).expect(1, MOVED)
  itemEvent(unit, { itemId, kind: 'out-of-service', faultId, reason: 'fault', actorId })
  unit.announce('inventory.item.withdrawn', { itemId, reason: 'out-of-service' }, { record: ['inventory.item', itemId] })
}

/** F2, F4: back in service once this fault no longer holds it and nothing else does. */
async function restore(unit: UnitView, f: Fault, actorId: string | null): Promise<CloseResult> {
  if (f.item_state !== 'out-of-service') return { restored: false, stillOut: [] }
  const remaining = (await stillOut(f.item_id, f.reason, null)).filter(s => !(s.reason === 'fault' && s.id === f.id))
  if (remaining.length) return { restored: false, stillOut: remaining }
  unit.add(sql`UPDATE inventory_items SET state = 'active', out_of_service_reason = NULL, updated_at = ${nowMs()}
    WHERE id = ${f.item_id} AND state = 'out-of-service' AND ${restorableSql(f.item_id)}`).expect(1, MOVED)
  itemEvent(unit, { itemId: f.item_id, kind: 'back-in-service', faultId: f.id, actorId })
  unit.announce('inventory.item.restored', { itemId: f.item_id }, { record: ['inventory.item', f.item_id] })
  return { restored: true, stillOut: [] }
}

async function productionOrRefuse(productionId: string | undefined): Promise<void> {
  if (!productionId) return
  if (!await first('SELECT 1 FROM core_productions WHERE id = ?', productionId)) refuse('inventory.fault.no-production', 'There is no such production.', { status: 404 })
}

/** F1, INV-36: a fault from the form, the item page or a show report's link. */
export async function reportFault(unit: UnitView, actor: Actor, input: ReportInput): Promise<ReportResult> {
  const item = await first<{ state: string, department_id: string }>('SELECT i.state, c.department_id FROM inventory_items i JOIN inventory_categories c ON c.id = i.category_id WHERE i.id = ?', input.itemId)
  if (!item) return refuse('inventory.item.not-found', 'There is no such item.', { status: 404 })
  if (item.state === 'disposed') refuse('inventory.fault.item-gone', 'This item has been disposed of.', { status: 409 })
  await productionOrRefuse(input.productionId)
  const faultId = newId('kft')
  const at = nowMs()
  const actorId = actor.accountId ?? null
  unit.add(sql`INSERT INTO inventory_faults (id, item_id, state, takes_out_of_service, description, source, production_id, reported_by, created_at, updated_at)
    VALUES (${faultId}, ${input.itemId}, 'open', ${input.unsafe ? 1 : 0}, ${input.description}, ${input.productionId ? 'show-report' : 'report'}, ${input.productionId ?? null}, ${actorId}, ${at}, ${at})`)
  itemEvent(unit, { itemId: input.itemId, kind: 'fault-reported', faultId, actorId })
  if (input.unsafe && item.state === 'active') takeOut(unit, input.itemId, faultId, actorId)
  unit.announce('inventory.fault.reported', { faultId, itemId: input.itemId }, { record: ['inventory.fault', faultId] })
  unit.audit({ action: 'create', record: ['inventory.fault', faultId], detail: { unsafe: String(input.unsafe) } })
  return { faultId, canManage: (await can(actor, 'inventory.fault.manage', ['inventory.department', item.department_id])).allowed }
}

/** F3: writing off proposes the item's disposal, scrapped by default, unless one of any kind is already open. */
function proposeDisposal(unit: UnitView, f: Fault, actorId: string | null): void {
  const at = nowMs()
  unit.add(sql`INSERT INTO inventory_disposals (id, item_id, quantity, state, method, value_at_disposal, proposed_by, created_at, updated_at)
    SELECT ${newId('kdis')}, ${f.item_id}, ${f.quantity}, 'proposed', 'scrapped', ${f.value}, ${actorId}, ${at}, ${at}
    WHERE NOT EXISTS (SELECT 1 FROM inventory_disposals WHERE item_id = ${f.item_id} AND state IN ('proposed', 'approved'))`)
}

/** F2, F3, INV-37: repaired brings the item back if nothing else holds it; written off proposes its disposal. */
export async function closeFault(unit: UnitView, actor: Actor, faultId: string, input: CloseInput): Promise<CloseResult> {
  const f = await faultOrRefuse(faultId)
  mustBeOpen(f)
  const actorId = actor.accountId ?? null
  unit.add(sql`UPDATE inventory_faults SET state = ${input.outcome}, resolution = ${input.resolution}, closed_by = ${actorId}, closed_at = ${nowMs()}, updated_at = ${nowMs()}
    WHERE id = ${faultId} AND state = 'open'`).expect(1, CHANGED)
  const condition = input.outcome === 'repaired' ? input.condition : undefined
  itemEvent(unit, { itemId: f.item_id, kind: 'fault-closed', faultId, reason: input.outcome, condition, actorId })
  unit.announce('inventory.fault.closed', { faultId, itemId: f.item_id, outcome: input.outcome }, { record: ['inventory.fault', faultId] })
  unit.audit({ action: 'update', record: ['inventory.fault', faultId], detail: { to: input.outcome } })
  if (!condition) {
    proposeDisposal(unit, f, actorId)
    return { restored: false, stillOut: [] }
  }
  unit.add(sql`UPDATE inventory_items SET condition = ${condition}, updated_at = ${nowMs()} WHERE id = ${f.item_id}`)
  return f.takes_out ? await restore(unit, f, actorId) : { restored: false, stillOut: [] }
}

/** INV-37: a repair that did not hold. A written-off fault goes with its disposal instead. */
export async function reopenFault(unit: UnitView, actor: Actor, faultId: string): Promise<void> {
  const f = await faultOrRefuse(faultId)
  if (f.state !== 'repaired') refuse('inventory.fault.not-reopenable', 'Only a repaired fault can be reopened.', { status: 409, remedy: 'A written-off item is dealt with by its disposal.' })
  if (f.item_state === 'disposed') refuse('inventory.fault.item-gone', 'This item has been disposed of.', { status: 409 })
  const actorId = actor.accountId ?? null
  unit.add(sql`UPDATE inventory_faults SET state = 'open', closed_by = NULL, closed_at = NULL, updated_at = ${nowMs()} WHERE id = ${faultId} AND state = 'repaired'`).expect(1, CHANGED)
  itemEvent(unit, { itemId: f.item_id, kind: 'fault-reported', faultId, reason: 'reopened', actorId })
  unit.audit({ action: 'update', record: ['inventory.fault', faultId], detail: { to: 'open' } })
  if (f.takes_out && f.item_state === 'active') takeOut(unit, f.item_id, faultId, actorId)
  unit.announce('inventory.fault.reported', { faultId, itemId: f.item_id }, { record: ['inventory.fault', faultId] })
}

/** F1: a lead decides whether an open fault keeps the item out; usable again brings it back if nothing else holds it. */
export async function setUnsafe(unit: UnitView, actor: Actor, faultId: string, unsafe: boolean): Promise<CloseResult> {
  const f = await faultOrRefuse(faultId)
  mustBeOpen(f)
  if (!!f.takes_out === unsafe) return { restored: false, stillOut: [] }
  const actorId = actor.accountId ?? null
  unit.add(sql`UPDATE inventory_faults SET takes_out_of_service = ${unsafe ? 1 : 0}, updated_at = ${nowMs()}
    WHERE id = ${faultId} AND state = 'open' AND takes_out_of_service = ${f.takes_out}`).expect(1, CHANGED)
  itemEvent(unit, { itemId: f.item_id, kind: 'edited', faultId, reason: unsafe ? 'fault-unsafe' : 'fault-usable', actorId })
  unit.audit({ action: 'update', record: ['inventory.fault', faultId], detail: { unsafe: String(unsafe) } })
  if (!unsafe) return await restore(unit, f, actorId)
  if (f.item_state === 'active') takeOut(unit, f.item_id, faultId, actorId)
  return { restored: false, stillOut: [] }
}
