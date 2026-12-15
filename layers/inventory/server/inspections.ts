// Recording inspections (N2, N5, N6, N8, N9): one save writes the result, recomputes the due from the
// newest result not superseded, and acts on the item: a fail takes it out with a fault, a pass after
// a fail brings it back only if nothing else holds it out (F4).
import { sql, type SQL } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, requireAbility, type Actor, type UnitView } from '#kit'
import { operatingDayOf } from '#modules/core'
import type { ExcuseInput, RecordInput, RecordResult, StillOut } from '../shared/inspections'
import { needsFor } from './desk-reading'
import { itemEvent as event } from './item-events'

interface Due {
  applies: number
  department_id: string
  interval_days: number
  requirements: string
  contractor_allowed: number
  kind: string
  state: string
  reason: string | null
}

async function dueOf(itemId: string, kindId: string): Promise<Due> {
  const due = await first<Due>(`SELECT u.applies, c.department_id, k.interval_days, k.inspector_requirements AS requirements, k.contractor_allowed, k.name AS kind,
      i.state, i.out_of_service_reason AS reason
    FROM inventory_inspection_dues u JOIN inventory_inspection_kinds k ON k.id = u.kind_id JOIN inventory_items i ON i.id = u.item_id
    JOIN inventory_categories c ON c.id = i.category_id WHERE u.item_id = ? AND u.kind_id = ?`, itemId, kindId)
  if (!due) return refuse('inventory.inspection.not-due', 'This kind of inspection is not set for this item.', { status: 404 })
  if (!due.applies) refuse('inventory.inspection.excused', 'This item is excused from this kind of inspection.', { status: 409, remedy: 'Make it apply again first.' })
  if (due.state === 'disposed' || due.state === 'missing') refuse('inventory.inspection.item-gone', 'This item is not here to inspect.', { status: 409 })
  return due
}

/** N5: the recorder must meet the kind's requirements, unless a contractor did it or someone overrides. */
async function overrideFor(actor: Actor, due: Due, input: RecordInput): Promise<string | null> {
  if (input.contractor) {
    if (!due.contractor_allowed) refuse('inventory.inspection.no-contractor', `A contractor's ${due.kind} is not accepted.`, { status: 422 })
    return null
  }
  const refs = JSON.parse(due.requirements) as string[]
  const needs = await needsFor(actor.accountId ?? null, refs)
  const unmet = [...needs.values()].filter(n => !n.met).map(n => n.ref)
  if (!unmet.length) return null
  if (!input.override) refuse('inventory.requirement.not-met', `You do not meet what recording a ${due.kind} needs.`, { status: 409, detail: { needs: unmet.join(',') }, remedy: 'Ask someone trained, or someone who may override.' })
  await requireAbility(actor, 'inventory.requirement.override', ['inventory.department', due.department_id])
  return actor.accountId ?? null
}

// N9: the due follows the newest result that nothing supersedes.
const NEWEST = (column: 'id' | 'next_due_on') => sql.raw(`(SELECT n.${column} FROM inventory_inspections n WHERE n.item_id = inventory_inspection_dues.item_id AND n.kind_id = inventory_inspection_dues.kind_id
  AND NOT EXISTS (SELECT 1 FROM inventory_inspections s WHERE s.supersedes_id = n.id) ORDER BY n.done_on DESC, n.created_at DESC, n.id DESC LIMIT 1)`)

/** F4: no open fault that takes it out, no applying kind whose latest result is a fail, no by-hand reason. */
export function restorableSql(itemId: string): SQL {
  return sql`NOT EXISTS (SELECT 1 FROM inventory_faults f WHERE f.item_id = ${itemId} AND f.state = 'open' AND f.takes_out_of_service = 1)
    AND NOT EXISTS (SELECT 1 FROM inventory_inspection_dues u JOIN inventory_inspections n ON n.id = u.last_inspection_id WHERE u.item_id = ${itemId} AND u.applies = 1 AND n.result = 'fail')
    AND coalesce(inventory_items.out_of_service_reason, '') <> 'by-hand'`
}

/** What would still hold the item out once this kind's latest result is a pass (F4), for the screen to name. */
export async function stillOut(itemId: string, reason: string | null, passedKindId: string | null, closingFaultId: string | null = null): Promise<StillOut[]> {
  const faults = await all<{ id: string }>('SELECT id FROM inventory_faults WHERE item_id = ? AND state = \'open\' AND takes_out_of_service = 1 AND id <> ? ORDER BY created_at', itemId, closingFaultId ?? '')
  const failed = await all<{ kind_id: string, name: string }>(`SELECT u.kind_id, k.name FROM inventory_inspection_dues u JOIN inventory_inspections n ON n.id = u.last_inspection_id
    JOIN inventory_inspection_kinds k ON k.id = u.kind_id WHERE u.item_id = ? AND u.applies = 1 AND n.result = 'fail' AND u.kind_id <> ? ORDER BY lower(k.name)`, itemId, passedKindId ?? '')
  return [
    ...faults.map(f => ({ reason: 'fault' as const, id: f.id })),
    ...failed.map(f => ({ reason: 'inspection' as const, id: f.kind_id, kind: f.name })),
    ...reason === 'by-hand' ? [{ reason: 'by-hand' as const }] : [],
  ]
}

/** N6: out of service at once, with a fault from the inspection, in the same unit. */
function failItem(unit: UnitView, due: Due, input: RecordInput, ids: { inspectionId: string, actorId: string | null }): void {
  const faultId = newId('kft')
  const at = nowMs()
  unit.add(sql`INSERT INTO inventory_faults (id, item_id, state, takes_out_of_service, description, source, inspection_id, reported_by, created_at, updated_at)
    VALUES (${faultId}, ${input.itemId}, 'open', 1, ${input.fault ?? `Failed its ${due.kind}.`}, 'inspection', ${ids.inspectionId}, ${ids.actorId}, ${at}, ${at})`)
  unit.add(sql`UPDATE inventory_items SET state = 'out-of-service', out_of_service_reason = coalesce(out_of_service_reason, 'inspection-failed'), updated_at = ${at}
    WHERE id = ${input.itemId} AND state IN ('active', 'out-of-service')`)
  if (due.state === 'active') {
    event(unit, { itemId: input.itemId, kind: 'out-of-service', inspectionId: ids.inspectionId, reason: 'inspection-failed', actorId: ids.actorId })
    unit.announce('inventory.item.withdrawn', { itemId: input.itemId, reason: 'out-of-service' }, { record: ['inventory.item', input.itemId] })
  }
  event(unit, { itemId: input.itemId, kind: 'fault-reported', faultId, actorId: ids.actorId })
  unit.announce('inventory.fault.reported', { faultId, itemId: input.itemId }, { record: ['inventory.item', input.itemId] })
}

/** N8, F4: a pass brings the item back only when nothing else holds it out; the screen hears what does. */
async function passItem(unit: UnitView, due: Due, input: RecordInput, ids: { inspectionId: string, actorId: string | null, closedFaultId: string | null }): Promise<Omit<RecordResult, 'inspectionId'>> {
  if (due.state !== 'out-of-service') return { restored: false, stillOut: [] }
  const remaining = await stillOut(input.itemId, due.reason, input.kindId, ids.closedFaultId)
  if (remaining.length) return { restored: false, stillOut: remaining }
  unit.add(sql`UPDATE inventory_items SET state = 'active', out_of_service_reason = NULL, updated_at = ${nowMs()}
    WHERE id = ${input.itemId} AND state = 'out-of-service' AND ${restorableSql(input.itemId)}`)
    .expect(1, { code: 'inventory.item.moved', reason: 'Something else has just changed this item.', remedy: 'Look at the item again.' })
  event(unit, { itemId: input.itemId, kind: 'back-in-service', inspectionId: ids.inspectionId, actorId: ids.actorId })
  unit.announce('inventory.item.restored', { itemId: input.itemId }, { record: ['inventory.item', input.itemId] })
  return { restored: true, stillOut: [] }
}

/** N9: a pass that corrects a fail closes the fault that fail opened, as repaired, so it no longer holds the item out. */
async function closeCorrectedFault(unit: UnitView, input: RecordInput, actorId: string | null): Promise<string | null> {
  if (input.result !== 'pass' || !input.supersedesId) return null
  const fault = await first<{ id: string }>('SELECT id FROM inventory_faults WHERE inspection_id = ? AND state = \'open\'', input.supersedesId)
  if (!fault) return null
  const at = nowMs()
  unit.add(sql`UPDATE inventory_faults SET state = 'repaired', resolution = 'Result corrected.', closed_by = ${actorId}, closed_at = ${at}, updated_at = ${at}
    WHERE id = ${fault.id} AND state = 'open'`).expect(1, { code: 'inventory.fault.state-changed', reason: 'Someone has just changed this fault.', remedy: 'Look at the item again.' })
  event(unit, { itemId: input.itemId, kind: 'fault-closed', faultId: fault.id, reason: 'repaired', actorId })
  unit.announce('inventory.fault.closed', { faultId: fault.id, itemId: input.itemId, outcome: 'repaired' }, { record: ['inventory.fault', fault.id] })
  return fault.id
}

/** Whether a result on this day would be the newest that counts, once `superseding` no longer does (N9). */
async function wouldBeNewest(input: RecordInput): Promise<boolean> {
  const later = await first<{ n: number }>(`SELECT count(*) AS n FROM inventory_inspections n WHERE n.item_id = ? AND n.kind_id = ? AND n.done_on > ? AND n.id <> ?
    AND NOT EXISTS (SELECT 1 FROM inventory_inspections s WHERE s.supersedes_id = n.id)`, input.itemId, input.kindId, input.doneOn, input.supersedesId ?? '')
  return !later?.n
}

async function checkSupersedes(input: RecordInput): Promise<void> {
  if (!input.supersedesId) return
  const old = await first<{ taken: number }>(`SELECT EXISTS (SELECT 1 FROM inventory_inspections s WHERE s.supersedes_id = o.id) AS taken
    FROM inventory_inspections o WHERE o.id = ? AND o.item_id = ? AND o.kind_id = ?`, input.supersedesId, input.itemId, input.kindId)
  if (!old) refuse('inventory.inspection.not-found', 'There is no such result for this item and kind.', { status: 404 })
  if (old.taken) refuse('inventory.inspection.superseded', 'That result has already been corrected.', { status: 409, remedy: 'Correct the newer one.' })
}

export async function recordInspection(unit: UnitView, actor: Actor, input: RecordInput): Promise<RecordResult> {
  const due = await dueOf(input.itemId, input.kindId)
  if (input.doneOn > await operatingDayOf(nowMs())) refuse('inventory.inspection.future', 'An inspection cannot be recorded before it is done.', { status: 422 })
  await checkSupersedes(input)
  const overriddenBy = await overrideFor(actor, due, input)
  const id = newId('kin')
  const actorId = actor.accountId ?? null
  const newest = await wouldBeNewest(input)
  unit.add(sql`INSERT INTO inventory_inspections (id, item_id, kind_id, done_on, result, readings, contractor, next_due_on, supersedes_id, requirement_overridden_by, recorded_by, created_at)
    VALUES (${id}, ${input.itemId}, ${input.kindId}, ${input.doneOn}, ${input.result}, ${input.readings}, ${input.contractor},
      ${input.result === 'pass' ? sql`date(${input.doneOn}, '+' || ${due.interval_days} || ' days')` : null}, ${input.supersedesId}, ${overriddenBy}, ${actorId}, ${nowMs()})`)
  unit.add(sql`UPDATE inventory_inspection_dues SET last_inspection_id = ${NEWEST('id')}, next_due_on = ${NEWEST('next_due_on')}
    WHERE item_id = ${input.itemId} AND kind_id = ${input.kindId} AND applies = 1`).expect(1, { code: 'inventory.inspection.excused', reason: 'This item has just been excused from this kind.' })
  event(unit, { itemId: input.itemId, kind: 'inspected', inspectionId: id, reason: input.result, actorId })
  unit.announce('inventory.inspection.recorded', { inspectionId: id, itemId: input.itemId, kindId: input.kindId, result: input.result }, { record: ['inventory.item', input.itemId] })
  const closedFaultId = await closeCorrectedFault(unit, input, actorId)
  if (!newest) return { inspectionId: id, restored: false, stillOut: [] }
  if (input.result === 'fail') {
    failItem(unit, due, input, { inspectionId: id, actorId })
    return { inspectionId: id, restored: false, stillOut: [] }
  }
  return { inspectionId: id, ...await passItem(unit, due, input, { inspectionId: id, actorId, closedFaultId }) }
}

/** N3: one item excused from a kind its category carries, with a reason code, or made to apply again. */
export async function setApplies(unit: UnitView, itemId: string, input: ExcuseInput, actorId: string | null): Promise<void> {
  const NOT_DUE = { code: 'inventory.inspection.not-due', reason: 'This kind of inspection is not set for this item.' }
  if (!input.applies) {
    unit.add(sql`UPDATE inventory_inspection_dues SET applies = 0, next_due_on = NULL WHERE item_id = ${itemId} AND kind_id = ${input.kindId} AND applies = 1`).expect(1, NOT_DUE)
    event(unit, { itemId, kind: 'edited', reason: `excused-${input.reason}`, actorId })
    return
  }
  const today = await operatingDayOf(nowMs())
  unit.add(sql`UPDATE inventory_inspection_dues SET applies = 1,
      next_due_on = CASE WHEN last_inspection_id IS NULL THEN ${today} ELSE (SELECT n.next_due_on FROM inventory_inspections n WHERE n.id = last_inspection_id) END
    WHERE item_id = ${itemId} AND kind_id = ${input.kindId} AND applies = 0
      AND EXISTS (SELECT 1 FROM inventory_items i JOIN inventory_category_inspections ci ON ci.category_id = i.category_id WHERE i.id = ${itemId} AND ci.kind_id = ${input.kindId})`).expect(1, NOT_DUE)
  event(unit, { itemId, kind: 'edited', reason: 'applies-again', actorId })
}
