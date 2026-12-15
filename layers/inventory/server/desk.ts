// The kit desk's writes (INV-22, INV-23): checking promised lines out to whoever collects, with their
// training checked at that moment, and taking them back, in part, lost or damaged (L11 to L15, K2 to K5).
import { sql } from 'drizzle-orm'
import { all, newId, nowMs, refuse, requireAbility, useDb, type Actor, type UnitView } from '#kit'
import { operatingDayOf } from '#modules/core'
import type { CheckOutInput, DeskLine, ReturnInput } from '../shared/desk'
import { deskLines } from './desk-reading'
import type { Loan } from './loans'
import { LOAN_MOVED as MOVED } from './moved'
import { loanEvents, type LoanEvent } from './item-events'
import { usableSql, type WindowSql } from './promise'

/** Lines chosen at the desk, each a top-level line of this loan in one of these states. */
function chosen(lines: DeskLine[], ids: string[], states: DeskLine['state'][]): DeskLine[] {
  const picked = ids.map(id => lines.find(l => l.id === id && !l.withLineId && states.includes(l.state)))
  if (picked.some(l => !l)) refuse('inventory.desk.not-on-loan', 'Something chosen is not on this loan, or has already gone.', { status: 409, remedy: 'Look at the loan again.' })
  return picked as DeskLine[]
}

/** K4: any line whose collector misses a requirement needs a holder of the override, with a reason. */
async function overrideFor(actor: Actor, loan: Loan, lines: DeskLine[], reason: string | null): Promise<Set<string>> {
  const unmet = lines.filter(l => l.needs.some(n => !n.met))
  if (!unmet.length) return new Set()
  const detail = Object.fromEntries(unmet.map(l => [l.id, l.needs.filter(n => !n.met).map(n => n.ref).join(',')]))
  if (!reason) refuse('inventory.requirement.not-met', 'The person collecting does not meet what some of this kit needs.', { status: 409, detail, remedy: 'Choose someone who does, or ask someone who may override.' })
  await requireAbility(actor, 'inventory.requirement.override', ['inventory.department', loan.departmentId])
  return new Set(unmet.map(l => l.id))
}

const notUsable = (tags: string) => ({ code: 'inventory.desk.not-usable', reason: `${tags} cannot go out now: out of service, proposed for disposal, or overdue an inspection.`, remedy: 'Take it off the loan, or put it right first.' })

/** I5: what goes out inside a container meets C4 as well; this read names any that does not. */
async function refuseUnusableContents(contents: DeskLine[], departmentId: string, w: WindowSql): Promise<void> {
  if (!contents.length) return
  const ids = JSON.stringify(contents.map(c => c.id))
  const stuck = await useDb().all<{ tag: string }>(sql`SELECT i.tag FROM inventory_loan_lines l JOIN inventory_items i ON i.id = l.item_id
    WHERE l.id IN (SELECT value FROM json_each(${ids})) AND NOT (${usableSql(sql`l.item_id`, departmentId, w)}) ORDER BY i.tag`)
  if (stuck.length) refuse('inventory.desk.not-usable', notUsable(stuck.map(r => r.tag).join(', ')).reason, { status: 409, remedy: 'Take its container off the loan, or put it right first.' })
}

/** The container's contents go out with it, each row guarded as the container's own is. */
function sendContents(unit: UnitView, out: { line: DeskLine, departmentId: string, window: WindowSql, count: number }, by: string | null): void {
  if (!out.count) return
  const at = nowMs()
  unit.add(sql`UPDATE inventory_loan_lines SET state = 'out', out_at = ${at}, out_by = ${by}, out_condition = (SELECT condition FROM inventory_items WHERE id = inventory_loan_lines.item_id), updated_at = ${at}
    WHERE with_line_id = ${out.line.id} AND state = 'promised' AND ${usableSql(sql`inventory_loan_lines.item_id`, out.departmentId, out.window)}`)
    .expect(out.count, notUsable(`Something in ${out.line.tag}`))
}

export async function checkOut(unit: UnitView, actor: Actor, loan: Loan, input: CheckOutInput): Promise<number> {
  if (loan.state !== 'approved' && loan.state !== 'out') refuse('inventory.loan.wrong-state', `A ${loan.state} loan cannot go out.`, { status: 409 })
  const today = await operatingDayOf(nowMs())
  if (today < await operatingDayOf(loan.startsAt)) refuse('inventory.desk.too-early', 'This loan has not started yet.', { status: 409, remedy: 'Move its start, which promises it again.' })
  const collector = input.collectorAccountId ?? loan.responsibleAccountId
  const read = await deskLines(loan.id, collector)
  const lines = chosen(read, input.lines.map(l => l.lineId), ['promised'])
  const contents = read.filter(l => l.state === 'promised' && lines.some(c => c.id === l.withLineId))
  const overridden = await overrideFor(actor, loan, lines, input.overrideReason)
  const at = nowMs()
  const by = actor.accountId ?? null
  // K5: whoever collects becomes responsible; the loan is Out from its first line (L11).
  unit.add(sql`UPDATE inventory_loans SET state = 'out', out_at = coalesce(out_at, ${at}), responsible_account_id = coalesce(${input.collectorAccountId}, responsible_account_id), updated_at = ${at}
    WHERE id = ${loan.id} AND state IN ('approved', 'out')`).expect(1, MOVED)
  const window = { from: at, to: at, startDay: today }
  await refuseUnusableContents(contents, loan.departmentId, window)
  for (const { lineId, condition } of input.lines) {
    const line = lines.find(l => l.id === lineId)!
    unit.add(sql`UPDATE inventory_loan_lines SET state = 'out', out_at = ${at}, out_by = ${by}, out_condition = ${condition}, updated_at = ${at}
      WHERE id = ${lineId} AND state = 'promised' AND ${usableSql(line.itemId, loan.departmentId, window)}`)
      .expect(1, notUsable(line.tag))
    sendContents(unit, { line, departmentId: loan.departmentId, window, count: contents.filter(c => c.withLineId === lineId).length }, by)
    unit.add(sql`UPDATE inventory_items SET condition = ${condition}, updated_at = ${at} WHERE id = ${line.itemId}`)
    if (overridden.has(lineId)) unit.add(sql`UPDATE inventory_loan_lines SET requirement_overridden_by = ${by} WHERE id = ${lineId}`) // exact-account: records who overrode, reads nobody's rows
  }
  loanEvents(unit, [...lines.map(l => ({ itemId: l.itemId, kind: 'checked-out', condition: input.lines.find(c => c.lineId === l.id)!.condition })), ...contents.map(l => ({ itemId: l.itemId, kind: 'checked-out' }))], { loanId: loan.id, actorId: by })
  unit.audit({ action: 'update', record: ['inventory.loan', loan.id], detail: { checkedOut: String(lines.length), ...(overridden.size ? { overrideReason: input.overrideReason!, overridden: [...overridden].join(',') } : {}) } })
  return lines.length
}

/** An item a return takes out of use, announced with the rest of the return's at the end. */
interface Withdrawn { itemId: string, reason: 'out-of-service' | 'missing' }

/** B4: items a return takes out of use leave other modules' diaries, as a fault or a failed inspection does: one set a return. */
function withdraw(unit: UnitView, items: readonly Withdrawn[]): void {
  unit.announce('inventory.item.withdrawn', items.map(({ itemId, reason }) => ({ payload: { itemId, reason }, record: ['inventory.item', itemId] as const })))
}

/** The items a line's return can take out of use: its item and, for a container, what is in it, while still active. */
async function activeOf(line: DeskLine): Promise<string[]> {
  return (await all<{ id: string }>('SELECT id FROM inventory_items WHERE (id = ? OR container_id = ?) AND state = \'active\' ORDER BY id', line.itemId, line.itemId)).map(r => r.id)
}

/** L14: damage opens a fault from the return, taking the item out of service, in the same unit. */
function openFault(unit: UnitView, loan: Loan, line: DeskLine, fault: { description: string, actorId: string | null }): string {
  const id = newId('kft')
  const at = nowMs()
  unit.add(sql`INSERT INTO inventory_faults (id, item_id, state, takes_out_of_service, description, source, loan_id, production_id, reported_by, created_at, updated_at)
    VALUES (${id}, ${line.itemId}, 'open', 1, ${fault.description}, 'return', ${loan.id}, ${loan.productionId}, ${fault.actorId}, ${at}, ${at})`)
  unit.add(sql`UPDATE inventory_items SET state = 'out-of-service', out_of_service_reason = 'fault', updated_at = ${at} WHERE id = ${line.itemId} AND state = 'active'`)
  return id
}

type Returned = ReturnInput['lines'][number]

/** L13: an individual item lost is missing; the lost part of a counted line is proposed for disposal as lost (D1). */
function markLost(unit: UnitView, line: DeskLine, at: number, by: string | null): void {
  unit.add(sql`UPDATE inventory_loan_lines SET state = 'lost', returned_at = ${at}, returned_by = ${by}, updated_at = ${at} WHERE (id = ${line.id} OR with_line_id = ${line.id}) AND state = 'out'`)
  if (line.tracking === 'individual') {
    unit.add(sql`UPDATE inventory_items SET state = 'missing', out_of_service_reason = NULL, updated_at = ${at}
      WHERE (id = ${line.itemId} OR container_id = ${line.itemId}) AND state IN ('active', 'out-of-service')`)
    return
  }
  const lost = line.quantity - line.returnedQuantity
  if (lost < 1 || !by) return
  const share = sql`CASE WHEN i.replacement_value IS NULL THEN NULL ELSE i.replacement_value * ${lost} / max(i.quantity, 1) END`
  // I2: a second loss joins the open loss, which goes back to proposed so its new size is decided again.
  unit.add(sql`UPDATE inventory_disposals SET quantity = quantity + ${lost}, state = 'proposed', decided_by = NULL, decided_at = NULL, updated_at = ${at},
      value_at_disposal = (SELECT CASE WHEN inventory_disposals.value_at_disposal IS NULL THEN NULL ELSE inventory_disposals.value_at_disposal + coalesce(${share}, 0) END FROM inventory_items i WHERE i.id = ${line.itemId})
    WHERE item_id = ${line.itemId} AND method = 'lost' AND state IN ('proposed', 'approved')`)
  unit.add(sql`INSERT OR IGNORE INTO inventory_disposals (id, item_id, quantity, state, method, value_at_disposal, proposed_by, created_at, updated_at)
    SELECT ${newId('kdis')}, i.id, ${lost}, 'proposed', 'lost', ${share}, ${by}, ${at}, ${at}
    FROM inventory_items i WHERE i.id = ${line.itemId}
      AND NOT EXISTS (SELECT 1 FROM inventory_disposals d WHERE d.item_id = i.id AND d.method = 'lost' AND d.state IN ('proposed', 'approved'))`)
}

/** L13: so many come back; the line is Returned once all have, its contents with it. */
function takeBack(unit: UnitView, line: DeskLine, r: Returned, by: string | null): void {
  const at = nowMs()
  const quantity = line.tracking === 'counted' ? r.quantity ?? line.quantity - line.returnedQuantity : 1
  unit.add(sql`UPDATE inventory_loan_lines SET returned_quantity = coalesce(returned_quantity, 0) + ${quantity}, returned_condition = ${r.condition}, returned_by = ${by},
      state = CASE WHEN coalesce(returned_quantity, 0) + ${quantity} >= quantity THEN 'returned' ELSE 'out' END,
      returned_at = CASE WHEN coalesce(returned_quantity, 0) + ${quantity} >= quantity THEN ${at} END, updated_at = ${at}
    WHERE id = ${line.id} AND state = 'out' AND coalesce(returned_quantity, 0) + ${quantity} <= quantity`)
    .expect(1, { code: 'inventory.desk.too-many', reason: `More of ${line.tag} than went out.`, remedy: 'Count again.' })
  unit.add(sql`UPDATE inventory_loan_lines SET state = 'returned', returned_quantity = quantity, returned_condition = ${r.condition}, returned_by = ${by}, returned_at = ${at}, updated_at = ${at}
    WHERE with_line_id = ${line.id} AND state = 'out'`)
  unit.add(sql`UPDATE inventory_items SET condition = ${r.condition}, updated_at = ${at} WHERE id = ${line.itemId} OR container_id = ${line.itemId}`)
}

/** L13: a lost line; an individual item and its contents go missing and leave the diary (B4). */
async function returnLost(unit: UnitView, line: DeskLine, { at, actorId, gone }: { at: number, actorId: string | null, gone: Withdrawn[] }): Promise<LoanEvent[]> {
  if (line.tracking === 'individual') gone.push(...(await activeOf(line)).map(itemId => ({ itemId, reason: 'missing' as const })))
  markLost(unit, line, at, actorId)
  return line.tracking === 'individual' ? [{ itemId: line.itemId, kind: 'marked-missing' }] : []
}

/** L13, L14: a line back in part or whole; damage opens a fault that takes an item in use out of service. */
async function returnOne(unit: UnitView, loan: Loan, { line, r }: { line: DeskLine, r: Returned }, { actorId, gone }: { actorId: string | null, gone: Withdrawn[] }): Promise<LoanEvent[]> {
  takeBack(unit, line, r, actorId)
  if (r.condition !== 'damaged') return [{ itemId: line.itemId, kind: 'returned', condition: r.condition }]
  const active = (await activeOf(line)).includes(line.itemId)
  const faultId = openFault(unit, loan, line, { description: r.fault!, actorId })
  unit.add(sql`UPDATE inventory_loan_lines SET fault_id = ${faultId} WHERE id = ${line.id}`)
  const events: LoanEvent[] = [{ itemId: line.itemId, kind: 'returned', condition: r.condition, faultId }, { itemId: line.itemId, kind: 'fault-reported', faultId }]
  if (!active) return events
  gone.push({ itemId: line.itemId, reason: 'out-of-service' })
  return [...events, { itemId: line.itemId, kind: 'out-of-service', faultId, reason: 'fault' }]
}

export async function returnLines(unit: UnitView, actorId: string | null, loan: Loan, input: ReturnInput): Promise<void> {
  if (loan.state !== 'out') refuse('inventory.loan.wrong-state', 'Only a loan that is out can come back.', { status: 409 })
  const all = await deskLines(loan.id, null)
  const lines = chosen(all, input.lines.map(l => l.lineId), ['out'])
  const at = nowMs()
  const events: LoanEvent[] = []
  const gone: Withdrawn[] = []
  for (const [i, line] of lines.entries()) {
    const r = input.lines[i]!
    events.push(...(r.lost ? await returnLost(unit, line, { at, actorId, gone }) : await returnOne(unit, loan, { line, r }, { actorId, gone })))
  }
  withdraw(unit, gone)
  loanEvents(unit, events, { loanId: loan.id, actorId })
  // L15: the loan is Returned by the unit that clears its last promised or out line.
  unit.add(sql`UPDATE inventory_loans SET state = 'returned', returned_at = ${at}, updated_at = ${at}
    WHERE id = ${loan.id} AND state = 'out' AND NOT EXISTS (SELECT 1 FROM inventory_loan_lines WHERE loan_id = ${loan.id} AND state IN ('promised', 'out'))`)
  unit.audit({ action: 'update', record: ['inventory.loan', loan.id], detail: { returned: String(lines.length) } })
}
