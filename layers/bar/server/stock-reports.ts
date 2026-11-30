// Stock reports for a range of instants (S14, BAR-43): what each location holds and its value at last
// cost, how each item moved, what was written off and why, and what counts found. Every figure is read
// from the movements, so a movement report run to now closes on the level table.
import { all } from '#kit'

type BaseUnit = 'each' | 'ml' | 'g'
interface Measured { stockItemId: string, name: string, baseUnit: BaseUnit, countUnitSize: number, packSize: number, packName: string }
export interface OnHandRow extends Measured { locationId: string, location: string, quantity: number, valueMinor: number | null }
export interface MovementRow extends Measured { locationId: string, location: string, opening: number, delivered: number, sold: number, wasted: number, adjusted: number, moved: number, closing: number }
export interface WastageRow extends Measured { reason: string, quantity: number, valueMinor: number | null }
export interface VarianceRow { stocktakeId: string, location: string, approvedAt: number, items: number, valueMinor: number | null }

const ITEM = 'i.id AS stockItemId, i.name, i.base_unit AS baseUnit, i.count_unit_size AS countUnitSize, i.pack_size AS packSize, i.pack_name AS packName'
// A value at the item's last pack cost, or null when none has been recorded.
const VALUE = (units: string) => `CASE WHEN i.cost_minor IS NULL THEN NULL ELSE CAST(round(${units} * i.cost_minor * 1.0 / i.pack_size) AS INTEGER) END`

/** What each location holds now, by item, with its value. */
export async function onHand(locationId: string | null): Promise<OnHandRow[]> {
  return await all<OnHandRow>(
    `SELECT ${ITEM}, l.location_id AS locationId, s.name AS location, l.quantity, ${VALUE('l.quantity')} AS valueMinor
       FROM bar_stock_levels l JOIN bar_stock_items i ON i.id = l.stock_item_id JOIN bar_stock_locations s ON s.id = l.location_id
      WHERE (?1 IS NULL OR l.location_id = ?1) AND (l.quantity <> 0 OR i.active = 1)
      ORDER BY lower(s.name), lower(i.name)`, locationId)
}

/** How each item moved at each location between two instants (`to` exclusive), from the level before to the level after. */
export async function movement(from: number, to: number, locationId: string | null): Promise<MovementRow[]> {
  const rows = await all<MovementRow>(
    `SELECT ${ITEM}, m.location_id AS locationId, s.name AS location,
            sum(CASE WHEN m.at < ?1 THEN m.quantity ELSE 0 END) AS opening,
            sum(CASE WHEN m.at >= ?1 AND m.kind = 'delivery' THEN m.quantity ELSE 0 END) AS delivered,
            -sum(CASE WHEN m.at >= ?1 AND m.kind IN ('sale', 'sale_reversal') THEN m.quantity ELSE 0 END) AS sold,
            -sum(CASE WHEN m.at >= ?1 AND m.kind = 'wastage' THEN m.quantity ELSE 0 END) AS wasted,
            sum(CASE WHEN m.at >= ?1 AND m.kind IN ('adjustment', 'opening') THEN m.quantity ELSE 0 END) AS adjusted,
            sum(CASE WHEN m.at >= ?1 AND m.kind IN ('transfer_in', 'transfer_out') THEN m.quantity ELSE 0 END) AS moved,
            sum(m.quantity) AS closing
       FROM bar_stock_movements m JOIN bar_stock_items i ON i.id = m.stock_item_id JOIN bar_stock_locations s ON s.id = m.location_id
      WHERE m.at < ?2 AND (?3 IS NULL OR m.location_id = ?3)
      GROUP BY m.stock_item_id, m.location_id ORDER BY lower(s.name), lower(i.name)`, from, to, locationId)
  return rows.map(r => ({ ...r, opening: Number(r.opening), delivered: Number(r.delivered), sold: Number(r.sold), wasted: Number(r.wasted), adjusted: Number(r.adjusted), moved: Number(r.moved), closing: Number(r.closing) }))
}

/** What was written off between two instants, by reason and item, with its value. */
export async function wastage(from: number, to: number, locationId: string | null): Promise<WastageRow[]> {
  return await all<WastageRow>(
    `SELECT ${ITEM}, coalesce(term.label, '') AS reason, -sum(m.quantity) AS quantity, ${VALUE('-sum(m.quantity)')} AS valueMinor
       FROM bar_stock_movements m JOIN bar_stock_items i ON i.id = m.stock_item_id LEFT JOIN core_terms term ON term.id = m.reason_term
      WHERE m.kind = 'wastage' AND m.at >= ?1 AND m.at < ?2 AND (?3 IS NULL OR m.location_id = ?3)
      GROUP BY term.label, m.stock_item_id ORDER BY lower(coalesce(term.label, '')), lower(i.name)`, from, to, locationId)
}

/** Each count approved between two instants: how many items it differed on, and the difference's value. */
export async function variance(from: number, to: number, locationId: string | null): Promise<VarianceRow[]> {
  return await all<VarianceRow>(
    `SELECT k.id AS stocktakeId, s.name AS location, k.approved_at AS approvedAt, k.variance_value_minor AS valueMinor,
            (SELECT count(*) FROM bar_stocktake_lines l WHERE l.stocktake_id = k.id AND l.counted IS NOT NULL AND l.expected IS NOT NULL AND l.counted <> l.expected) AS items
       FROM bar_stocktakes k JOIN bar_stock_locations s ON s.id = k.location_id
      WHERE k.state = 'approved' AND k.approved_at >= ?1 AND k.approved_at < ?2 AND (?3 IS NULL OR k.location_id = ?3)
      ORDER BY k.approved_at, k.id`, from, to, locationId)
}
