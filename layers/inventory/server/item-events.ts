// One line of an item's history (part 2, inventory_item_events), for the writes that make one event at a time.
import { sql } from 'drizzle-orm'
import { newId, nowMs, type UnitView } from '#kit'

export interface ItemEvent { itemId: string, kind: string, inspectionId?: string, faultId?: string, reason?: string, condition?: string, actorId: string | null }

export function itemEvent(unit: UnitView, row: ItemEvent): void {
  unit.add(sql`INSERT INTO inventory_item_events (id, item_id, kind, inspection_id, fault_id, reason, condition, actor, at)
    VALUES (${newId('kev')}, ${row.itemId}, ${row.kind}, ${row.inspectionId ?? null}, ${row.faultId ?? null}, ${row.reason ?? null}, ${row.condition ?? null}, ${row.actorId}, ${nowMs()})`)
}

export interface LoanEvent { itemId: string, kind: string, condition?: string | null, faultId?: string | null, reason?: string }

/** Many lines of history from one loan's desk work, set-wise in one statement. */
export function loanEvents(unit: UnitView, rows: LoanEvent[], by: { loanId: string, actorId: string | null }): void {
  if (!rows.length) return
  unit.add({
    sql: `INSERT INTO inventory_item_events (id, item_id, kind, loan_id, fault_id, reason, condition, actor, at)
          SELECT json_extract(value, '$.id'), json_extract(value, '$.itemId'), json_extract(value, '$.kind'), ?, json_extract(value, '$.faultId'), json_extract(value, '$.reason'), json_extract(value, '$.condition'), ?, ? FROM json_each(?)`,
    params: [by.loanId, by.actorId, nowMs(), JSON.stringify(rows.map(r => ({ id: newId('kev'), condition: null, faultId: null, reason: null, ...r })))],
  })
}
