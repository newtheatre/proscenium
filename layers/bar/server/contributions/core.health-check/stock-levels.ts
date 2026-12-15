// Every stock level equals the sum of its movements (Bar specification, part 5). Triggers keep them
// equal, so a difference means something wrote around them.
import { first } from '#kit'

export default {
  async check() {
    const row = await first<{ n: number }>(
      `SELECT (SELECT count(*) FROM bar_stock_levels l WHERE l.quantity <> coalesce((SELECT sum(m.quantity) FROM bar_stock_movements m WHERE m.stock_item_id = l.stock_item_id AND m.location_id = l.location_id), 0))
            + (SELECT count(*) FROM (SELECT 1 FROM bar_stock_movements m WHERE NOT EXISTS (SELECT 1 FROM bar_stock_levels l WHERE l.stock_item_id = m.stock_item_id AND l.location_id = m.location_id)
                GROUP BY m.stock_item_id, m.location_id HAVING sum(m.quantity) <> 0)) AS n`)
    const n = Number(row?.n ?? 0)
    if (n) return { state: 'failing', sentence: `${n === 1 ? 'One stock level does' : `${n} stock levels do`} not match the deliveries, sales and counts recorded.`, remedy: 'Report this as a fault: levels are kept by the database and should never differ.', to: '/console/bar/stock' }
    return { state: 'ok', sentence: 'Every stock level matches its recorded movements.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
