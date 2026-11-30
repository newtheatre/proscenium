// Low stock (BAR-38). An item is low while its total across locations is below its reorder level; a
// size is out at an outlet whose location holds less than one serving of something in its recipe.
import { sql } from 'drizzle-orm'
import { all, nowMs, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'

const TOTAL = sql`(SELECT coalesce(sum(l.quantity), 0) FROM bar_stock_levels l WHERE l.stock_item_id = bar_stock_items.id)`

/** Each size at an outlet that is out or low, by variant id; a size with no stock recipe is neither. */
export async function tillStock(outletId: string): Promise<Record<string, 'low' | 'out'>> {
  const rows = await all<{ variantId: string, out: number, low: number }>(
    `SELECT r.variant_id AS variantId,
            max(coalesce((SELECT l.quantity FROM bar_stock_levels l WHERE l.stock_item_id = i.id AND l.location_id = o.stock_location_id), 0) < r.quantity) AS out,
            max(i.reorder_level IS NOT NULL AND (SELECT coalesce(sum(l.quantity), 0) FROM bar_stock_levels l WHERE l.stock_item_id = i.id) < i.reorder_level) AS low
       FROM bar_outlets o JOIN bar_recipe_lines r ON r.stock_item_id IS NOT NULL JOIN bar_stock_items i ON i.id = r.stock_item_id
      WHERE o.id = ? AND o.stock_location_id IS NOT NULL
      GROUP BY r.variant_id`, outletId)
  return Object.fromEntries(rows.filter(r => r.out || r.low).map(r => [r.variantId, r.out ? 'out' : 'low'] as const))
}

/** Items that have gone below their reorder level since they were last announced. */
export async function newlyLow(): Promise<{ id: string, name: string }[]> {
  return await all<{ id: string, name: string }>(
    `SELECT id, name FROM bar_stock_items
      WHERE active = 1 AND reorder_level IS NOT NULL AND ran_low_at IS NULL
        AND (SELECT coalesce(sum(l.quantity), 0) FROM bar_stock_levels l WHERE l.stock_item_id = bar_stock_items.id) < reorder_level
      ORDER BY lower(name), id`)
}

/**
 * Announces one crossing, claimed by a guarded write so a second run announces nothing, and tells
 * whoever takes deliveries.
 */
export async function announceLow(unit: UnitView, item: { id: string, name: string }): Promise<void> {
  const at = nowMs()
  unit.add(sql`UPDATE bar_stock_items SET ran_low_at = ${at}, updated_at = ${at}
                WHERE id = ${item.id} AND ran_low_at IS NULL AND reorder_level IS NOT NULL AND ${TOTAL} < reorder_level`).expect(1)
  unit.announce('bar.stock-item.ran-low', { stockItemId: item.id }, { record: ['bar.stock-item', item.id] })
  const to = await holdersOf('bar.stock.receive')
  await notify(unit, 'bar.stock-item-low', { to, variables: { item: item.name }, dedupeKey: `bar.stock-item-low:${item.id}:${at}`, subject: ['bar.stock-item', item.id] })
}

/** Items back at or above their reorder level (or with none) may be announced again when they next fall. */
export function clearRecovered(unit: UnitView): void {
  const at = nowMs()
  unit.add(sql`UPDATE bar_stock_items SET ran_low_at = NULL, updated_at = ${at}
                WHERE ran_low_at IS NOT NULL AND (reorder_level IS NULL OR ${TOTAL} >= reorder_level)`)
}
