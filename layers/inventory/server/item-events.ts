// One line of an item's history (part 2, inventory_item_events), for the writes that make one event at a time.
import { sql } from 'drizzle-orm'
import { newId, nowMs, type UnitView } from '#kit'

export interface ItemEvent { itemId: string, kind: string, inspectionId?: string, faultId?: string, reason?: string, condition?: string, actorId: string | null }

export function itemEvent(unit: UnitView, row: ItemEvent): void {
  unit.add(sql`INSERT INTO inventory_item_events (id, item_id, kind, inspection_id, fault_id, reason, condition, actor, at)
    VALUES (${newId('kev')}, ${row.itemId}, ${row.kind}, ${row.inspectionId ?? null}, ${row.faultId ?? null}, ${row.reason ?? null}, ${row.condition ?? null}, ${row.actorId}, ${nowMs()})`)
}
