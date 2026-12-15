// A person party's row and invoices when two accounts merge. The older party row survives under the
// survivor's id and the newer fills only its empty terms (part 2); the newer is set aside until undo.
import { sql } from 'drizzle-orm'
import { all, recordMergeItems, type MergeRef, type MergeUndoAnswer, type UnitView } from '#kit'

interface Party { id: string, rowid: number, account: string, createdAt: number }

const FILLED = ['terms_days', 'default_tax_code', 'default_account_id'] as const
const BLANK = ['standing_reference', 'address', 'note'] as const
const CORE = sql`party_module = 'core'`

/** The party_id swap that puts one row under an id another row holds, through the merge's id as a spare. */
function swap(unit: UnitView, ref: MergeRef, from: string, to: string): void {
  const each = (a: string, b: string) => unit.add({ sql: "UPDATE invoicing_parties SET party_id = ? WHERE party_module = 'core' AND party_id = ?", params: [b, a] })
  each(to, ref.mergeId)
  each(from, to)
  each(ref.mergeId, from)
}

export async function joinPersonParties(unit: UnitView, ref: MergeRef): Promise<void> {
  const rows = await all<Party>("SELECT id, rowid, party_id AS account, created_at AS createdAt FROM invoicing_parties WHERE party_module = 'core' AND party_id IN (?, ?)", ref.survivorId, ref.mergedAccountId)
  const merged = rows.find(r => r.account === ref.mergedAccountId)
  const kept = rows.find(r => r.account === ref.survivorId)
  if (merged) await joinRows(unit, ref, merged, kept)
  // Invoices follow, except a supplier's bill whose number the survivor already has from them.
  const clash = sql`NOT (direction = 'in' AND number IS NOT NULL AND EXISTS (SELECT 1 FROM invoicing_invoices o WHERE o.party_module = 'core' AND o.party_id = ${ref.survivorId} AND o.direction = 'in' AND o.number = invoicing_invoices.number))`
  recordMergeItems(unit, { mergeId: ref.mergeId, table: 'invoicing_invoices', column: 'party_id', mergedAccountId: ref.mergedAccountId, where: sql`${CORE} AND ${clash}` })
  unit.add(sql`UPDATE invoicing_invoices SET party_id = ${ref.survivorId} WHERE ${CORE} AND party_id = ${ref.mergedAccountId} AND ${clash}`)
}

async function joinRows(unit: UnitView, ref: MergeRef, merged: Party, kept: Party | undefined): Promise<void> {
  const item = (action: 'moved' | 'set-aside', row: Party) => recordMergeItems(unit, { mergeId: ref.mergeId, table: 'invoicing_parties', column: 'party_id', mergedAccountId: ref.mergedAccountId, action, where: sql`rowid = ${row.rowid}` })
  if (!kept) {
    item('moved', merged)
    unit.add({ sql: "UPDATE invoicing_parties SET party_id = ? WHERE party_module = 'core' AND party_id = ? AND id = ?", params: [ref.survivorId, ref.mergedAccountId, merged.id] })
    return
  }
  const [older, newer] = merged.createdAt < kept.createdAt ? [merged, kept] : [kept, merged]
  fill(unit, older.id, newer.id)
  if (older === kept) {
    item('set-aside', merged)
    return
  }
  // The merged-away row is older: it takes the survivor's id and the survivor's own row is set aside.
  item('moved', merged)
  swap(unit, ref, ref.mergedAccountId, ref.survivorId)
  item('set-aside', kept)
}

/** Copies the newer row's terms into the older row's empty ones. */
function fill(unit: UnitView, olderId: string, newerId: string): void {
  const from = (c: string, empty: string) => `${c} = CASE WHEN ${c} ${empty} THEN (SELECT ${c} FROM invoicing_parties WHERE id = ?2) ELSE ${c} END`
  unit.add({
    sql: `UPDATE invoicing_parties SET ${[...FILLED.map(c => from(c, 'IS NULL')), ...BLANK.map(c => from(c, "= ''"))].join(', ')} WHERE id = ?1`, // not-policy: numbered parameters
    params: [olderId, newerId],
  })
}

/** Puts party_id back after the kit has put the account columns back; filled terms stay where they are. */
export async function partPersonParties(unit: UnitView, ref: MergeRef): Promise<MergeUndoAnswer> {
  const listed = (table: string, action: string) => `rowid IN (SELECT CAST(row_id AS INTEGER) FROM core_account_merge_items WHERE merge_id = ? AND table_name = '${table}' AND column_name = 'party_id' AND action = '${action}')`
  const [moved] = await all<{ n: number }>(`SELECT count(*) AS n FROM invoicing_parties WHERE party_id = ? AND ${listed('invoicing_parties', 'moved')}`, ref.survivorId, ref.mergeId)
  const [aside] = await all<{ n: number }>(`SELECT count(*) AS n FROM invoicing_parties WHERE party_id = ? AND ${listed('invoicing_parties', 'set-aside')}`, ref.mergedAccountId, ref.mergeId)
  if (moved?.n && aside?.n) swap(unit, ref, ref.survivorId, ref.mergedAccountId)
  else if (moved?.n) unit.add({ sql: `UPDATE invoicing_parties SET party_id = ? WHERE party_module = 'core' AND party_id = ? AND ${listed('invoicing_parties', 'moved')}`, params: [ref.mergedAccountId, ref.survivorId, ref.mergeId] })
  unit.add({ sql: `UPDATE invoicing_invoices SET party_id = ? WHERE party_module = 'core' AND party_id = ? AND ${listed('invoicing_invoices', 'moved')}`, params: [ref.mergedAccountId, ref.survivorId, ref.mergeId] })
  return { notRestored: 0 }
}
