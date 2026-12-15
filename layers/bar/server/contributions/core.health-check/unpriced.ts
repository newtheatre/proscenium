// Every active size of an active product has a price on Standard (Bar specification, part 5). A
// mixer measure is left out: its choice group prices it.
import { first, nowMs } from '#kit'

export default {
  async check() {
    const row = await first<{ n: number }>(
      `SELECT count(*) AS n FROM bar_variants v JOIN bar_products p ON p.id = v.product_id
        WHERE v.active = 1 AND p.active = 1 AND v.mixer_measure = 0
          AND coalesce((SELECT r.amount_minor FROM bar_prices r JOIN bar_price_lists l ON l.id = r.price_list_id AND l.system_key = 'standard'
                         WHERE r.variant_id = v.id AND r.effective_from <= ? ORDER BY r.effective_from DESC, r.id DESC LIMIT 1), -1) < 0`, nowMs())
    const n = Number(row?.n ?? 0)
    if (n) return { state: 'warning', sentence: `${n === 1 ? 'One product size has' : `${n} product sizes have`} no Standard price, so the till cannot sell ${n === 1 ? 'it' : 'them'}.`, remedy: 'Give each a price on Standard under Products in Admin.', to: '/admin/modules/bar/products' }
    return { state: 'ok', sentence: 'Every product on sale has a Standard price.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
