// Disposals (D1 to D5, INV-38, INV-39): a lead proposes, a second person approves, and once it has
// physically gone the proposer or approver marks it done, which tidies up in the same unit (D3).
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, useSetting, type Actor, type UnitView } from '#kit'
import type { ProposeInput } from '../shared/disposals'
import { itemEvent } from './item-events'
import { tellDepartment } from './messages'
import { BELOW_HELD, peakHeldSql, refuseBelowHeld } from './promise'
import { oneLoan } from './telling'

interface Disposal { id: string, item_id: string, tag: string, name: string, state: string, quantity: number, method: string, value: number | null, proposed_by: string, decided_by: string | null, tracking: string, item_quantity: number }

const CHANGED = { code: 'inventory.disposal.state-changed', reason: 'Someone has just changed this disposal.', remedy: 'Look at it again.' }
const TAKES_RECIPIENT = new Set(['sold', 'donated', 'recycled', 'returned-to-owner'])

export async function disposalOrRefuse(id: string): Promise<Disposal> {
  const d = await first<Disposal>(`SELECT d.id, d.item_id, i.tag, i.name, d.state, d.quantity, d.method, d.value_at_disposal AS value, d.proposed_by, d.decided_by,
      i.tracking, i.quantity AS item_quantity FROM inventory_disposals d JOIN inventory_items i ON i.id = d.item_id WHERE d.id = ?`, id)
  if (!d) return refuse('inventory.disposal.not-found', 'There is no such disposal.', { status: 404 })
  return d
}

interface ItemFacts { state: string, tracking: string, quantity: number, ownership: string, value: number | null }

function checkProposal(item: ItemFacts, input: ProposeInput): void {
  if (item.state === 'disposed') refuse('inventory.disposal.item-gone', 'This item has already been disposed of.', { status: 409 })
  if (input.quantity > (item.tracking === 'individual' ? 1 : item.quantity))
    refuse('inventory.disposal.quantity', `There ${item.quantity === 1 ? 'is' : 'are'} only ${item.quantity} to dispose of.`, { status: 422, fields: { quantity: 'too-many' } })
  if (input.method === 'returned-to-owner' && item.ownership === 'owned')
    refuse('inventory.disposal.not-hired', 'Only hired-in or borrowed-in kit goes back to an owner.', { status: 422, fields: { method: 'owned' } })
  if (input.policeReference && input.method !== 'stolen')
    refuse('inventory.disposal.police-reference', 'A police reference is only for stolen kit.', { status: 422, fields: { policeReference: 'not-stolen' } })
}

/** D1, D5, INV-38: one open disposal an item; the item stays put but is promised no more. */
export async function proposeDisposal(unit: UnitView, actor: Actor, itemId: string, input: ProposeInput): Promise<string> {
  const item = await first<ItemFacts>('SELECT state, tracking, quantity, ownership, replacement_value AS value FROM inventory_items WHERE id = ?', itemId)
  if (!item) return refuse('inventory.item.not-found', 'There is no such item.', { status: 404 })
  checkProposal(item, input)
  const id = newId('kdis')
  const at = nowMs()
  const value = item.value === null ? null : Math.round(item.value * input.quantity / Math.max(item.quantity, 1))
  unit.add(sql`INSERT INTO inventory_disposals (id, item_id, quantity, state, method, recipient, police_reference, value_at_disposal, proposed_by, created_at, updated_at)
    SELECT ${id}, ${itemId}, ${input.quantity}, 'proposed', ${input.method}, ${TAKES_RECIPIENT.has(input.method) ? input.recipient : null}, ${input.policeReference}, ${value}, ${actor.accountId ?? null}, ${at}, ${at}
    WHERE NOT EXISTS (SELECT 1 FROM inventory_disposals WHERE item_id = ${itemId} AND state IN ('proposed', 'approved'))`)
    .expect(1, { code: 'inventory.disposal.exists', reason: 'This item already has a disposal waiting.', remedy: 'Decide that one first.' })
  itemEvent(unit, { itemId, kind: 'edited', reason: 'disposal-proposed', actorId: actor.accountId ?? null })
  unit.audit({ action: 'create', record: ['inventory.disposal', id], detail: { method: input.method, quantity: String(input.quantity) } })
  return id
}

/** D2: a second person approves or declines; the route's ability refuses the proposer. */
export async function decideDisposal(unit: UnitView, actor: Actor, disposalId: string, decision: 'approved' | 'declined'): Promise<void> {
  const d = await disposalOrRefuse(disposalId)
  if (d.state !== 'proposed') refuse(CHANGED.code, 'This disposal has already been decided.', { status: 409 })
  unit.add(sql`UPDATE inventory_disposals SET state = ${decision}, decided_by = ${actor.accountId ?? null}, decided_at = ${nowMs()}, updated_at = ${nowMs()}
    WHERE id = ${disposalId} AND state = 'proposed'`).expect(1, CHANGED)
  if (decision === 'declined') itemEvent(unit, { itemId: d.item_id, kind: 'edited', reason: 'disposal-declined', actorId: actor.accountId ?? null })
  unit.audit({ action: 'update', record: ['inventory.disposal', disposalId], detail: { to: decision } })
}

/** D2: the proposer or approver once approved; the proposer alone when it is worth no more than the setting allows. */
export async function mayFinish(actor: Actor, d: Pick<Disposal, 'state' | 'proposed_by' | 'decided_by' | 'value'>): Promise<boolean> {
  const who = actor.accountId
  if (!who) return false
  if (d.state === 'approved') return who === d.proposed_by || who === d.decided_by
  if (d.state !== 'proposed' || who !== d.proposed_by) return false
  const above = await useSetting('inventory.disposals.approve-above') as number
  return above > 0 && (d.value ?? 0) <= above
}

/** D3: every listed or promised line for the item is cancelled, contents first, and each loan's department told. */
async function withdrawPromises(unit: UnitView, d: Disposal): Promise<void> {
  const loans = await all<{ loan_id: string }>('SELECT DISTINCT loan_id FROM inventory_loan_lines WHERE item_id = ? AND state IN (\'listed\', \'promised\')', d.item_id)
  const at = nowMs()
  unit.add(sql`UPDATE inventory_loan_lines SET state = 'cancelled', updated_at = ${at}
    WHERE with_line_id IN (SELECT id FROM inventory_loan_lines WHERE item_id = ${d.item_id} AND state IN ('listed', 'promised')) AND state IN ('listed', 'promised')`)
  unit.add(sql`UPDATE inventory_loan_lines SET state = 'cancelled', updated_at = ${at} WHERE item_id = ${d.item_id} AND state IN ('listed', 'promised')`)
  for (const { loan_id } of loans) {
    const loan = await oneLoan(loan_id)
    if (loan) await tellDepartment(unit, 'inventory.kit-withdrawn', { loan, dedupeKey: `withdrawn:${d.id}:${loan.id}`, variables: { department: loan.department, item: `${d.tag} ${d.name}`, loan: loan.id } })
  }
}

/** D3, INV-39: done is final. The item, or part of a counted one, leaves; a whole item leaves its container, promises and inspections. */
export async function finishDisposal(unit: UnitView, actor: Actor, disposalId: string): Promise<void> {
  const d = await disposalOrRefuse(disposalId)
  if (d.state !== 'proposed' && d.state !== 'approved') refuse(CHANGED.code, 'This disposal is already closed.', { status: 409 })
  if (!await mayFinish(actor, d)) refuse('inventory.disposal.needs-approval', 'Someone else must approve this disposal first.', { status: 409, remedy: 'Ask a holder of the approval to look at it.' })
  const whole = d.tracking === 'individual' || d.quantity >= d.item_quantity
  // Part of counted stock may go while the rest is lent, so long as what is left covers what is held at once.
  if (!whole) await refuseBelowHeld(d.item_id, d.item_quantity - d.quantity)
  else if (await first('SELECT 1 FROM inventory_loan_lines WHERE item_id = ? AND state = \'out\'', d.item_id))
    refuse('inventory.item.in-use', 'This item is out on a loan.', { status: 409, remedy: 'Take it back at the kit desk first.' })
  const at = nowMs()
  const actorId = actor.accountId ?? null
  unit.add(sql`UPDATE inventory_disposals SET state = 'done', done_at = ${at}, updated_at = ${at} WHERE id = ${disposalId} AND state = ${d.state}`).expect(1, CHANGED)
  unit.add(sql`UPDATE inventory_items SET quantity = CASE WHEN tracking = 'counted' THEN quantity - ${d.quantity} ELSE quantity END,
      state = ${whole ? 'disposed' : sql`state`}, out_of_service_reason = ${whole ? null : sql`out_of_service_reason`}, container_id = ${whole ? null : sql`container_id`}, updated_at = ${at}
    WHERE id = ${d.item_id} AND state <> 'disposed' AND quantity >= ${d.quantity}`)
    .expect(1, { code: 'inventory.item.moved', reason: 'Something else has just changed this item.', remedy: 'Look at the item again.' })
  if (!whole) {
    unit.add(sql`UPDATE inventory_items SET updated_at = updated_at WHERE id = ${d.item_id} AND quantity >= ${peakHeldSql(d.item_id, at)}`).expect(1, BELOW_HELD)
    // Another open disposal (one a method) is cut to what is left, its value in proportion, so it can still be done.
    const left = sql`(SELECT quantity FROM inventory_items WHERE id = ${d.item_id})`
    unit.add(sql`UPDATE inventory_disposals SET quantity = ${left}, updated_at = ${at},
        value_at_disposal = CASE WHEN value_at_disposal IS NULL THEN NULL ELSE CAST(round(CAST(value_at_disposal AS REAL) * ${left} / quantity) AS INTEGER) END
      WHERE item_id = ${d.item_id} AND id <> ${disposalId} AND state IN ('proposed', 'approved') AND quantity > ${left}`)
  }
  itemEvent(unit, { itemId: d.item_id, kind: 'disposed', reason: whole ? d.method : 'part', actorId })
  if (whole) {
    // Another disposal still open for the item, such as a loss recorded meanwhile, has nothing left to dispose of.
    unit.add(sql`UPDATE inventory_disposals SET state = 'declined', decided_at = ${at}, updated_at = ${at} WHERE item_id = ${d.item_id} AND id <> ${disposalId} AND state IN ('proposed', 'approved')`)
    unit.add(sql`UPDATE inventory_items SET container_id = NULL, updated_at = ${at} WHERE container_id = ${d.item_id}`)
    unit.add(sql`UPDATE inventory_inspection_dues SET applies = 0, next_due_on = NULL WHERE item_id = ${d.item_id}`)
    await withdrawPromises(unit, d)
    unit.announce('inventory.item.withdrawn', { itemId: d.item_id, reason: 'disposed' }, { record: ['inventory.item', d.item_id] })
  }
  unit.announce('inventory.disposal.done', { disposalId, itemId: d.item_id, method: d.method }, { record: ['inventory.disposal', disposalId] })
  unit.audit({ action: 'update', record: ['inventory.disposal', disposalId], detail: { to: 'done' } })
}
