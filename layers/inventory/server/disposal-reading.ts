// What the disposals screens read (S9, INV-38, INV-39): the queue for approvers and an item's open disposal.
import { all, can, first, type Actor } from '#kit'
import type { DisposalRow, ItemDisposal } from '../shared/disposals'
import { mayFinish } from './disposals'

const DISPOSALS = `SELECT d.id, d.item_id, i.tag, i.name, dp.name AS department, d.quantity, i.tracking, d.state, d.method, d.recipient, d.police_reference,
    d.value_at_disposal AS value, i.currency, d.proposed_by, d.decided_by, d.created_at, (SELECT CASE WHEN a.anonymised_at IS NULL THEN a.name END FROM core_accounts a WHERE a.id = d.proposed_by) AS proposer
  FROM inventory_disposals d JOIN inventory_items i ON i.id = d.item_id JOIN inventory_categories c ON c.id = i.category_id JOIN inventory_departments dp ON dp.id = c.department_id`

interface Row { id: string, item_id: string, tag: string, name: string, department: string, quantity: number, tracking: DisposalRow['tracking'], state: DisposalRow['state'], method: DisposalRow['method'], recipient: string | null, police_reference: string | null, value: number | null, currency: string, proposed_by: string, decided_by: string | null, created_at: number, proposer: string | null }

const toRow = (r: Row, actor: Actor): DisposalRow => ({
  id: r.id, itemId: r.item_id, tag: r.tag, name: r.name, department: r.department, quantity: r.quantity, tracking: r.tracking, state: r.state, method: r.method,
  recipient: r.recipient, policeReference: r.police_reference, value: r.value, currency: r.currency, proposer: r.proposer, proposedAt: r.created_at, mine: !!actor.accountId && r.proposed_by === actor.accountId,
})

async function withRights(r: Row, actor: Actor): Promise<ItemDisposal> {
  const canDecide = r.state === 'proposed' && (await can(actor, 'inventory.disposal.approve', ['inventory.disposal', r.id])).allowed
  return { ...toRow(r, actor), canDecide, canFinish: await mayFinish(actor, r) }
}

/** S9: open disposals this person may decide or finish, oldest first. */
export async function openDisposals(actor: Actor): Promise<ItemDisposal[]> {
  const rows = await all<Row>(`${DISPOSALS} WHERE d.state IN ('proposed', 'approved') ORDER BY d.created_at, d.id`)
  const shown: ItemDisposal[] = []
  for (const r of rows) {
    const d = await withRights(r, actor)
    if (d.canDecide || d.canFinish || d.mine) shown.push(d)
  }
  return shown
}

export async function itemDisposal(itemId: string, actor: Actor): Promise<ItemDisposal | null> {
  const r = await first<Row>(`${DISPOSALS} WHERE d.item_id = ? AND d.state IN ('proposed', 'approved')`, itemId)
  return r ? await withRights(r, actor) : null
}
