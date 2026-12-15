// What paid sales took, less what was refunded line by line, is what the ledger holds on Bar's own
// accounts with VAT added back, as Reports reads both. A difference names the amounts (R5).
import { all } from '#kit'
import { moduleTakings } from '#modules/finance'

const pounds = (minor: number) => (minor / 100).toFixed(2) // not-policy: pence to pounds

export default {
  async check() {
    const ledger = await moduleTakings('bar', 0, Number.MAX_SAFE_INTEGER)
    const sold = await all<{ currency: string, taken: number }>(
      `SELECT s.currency, sum(l.amount_minor - coalesce((SELECT sum(r.amount_minor) FROM bar_sale_reversals r WHERE r.sale_line_id = l.id AND r.state = 'succeeded'), 0)) AS taken
         FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id WHERE s.state = 'paid' GROUP BY s.currency`)
    const apart: string[] = []
    for (const currency of new Set([...ledger.map(l => l.currency), ...sold.map(s => s.currency)])) {
      const inLedger = ledger.find(l => l.currency === currency)?.grossMinor ?? 0
      const taken = Number(sold.find(s => s.currency === currency)?.taken ?? 0)
      if (inLedger !== taken) apart.push(`Bar income is ${pounds(inLedger)} ${currency} in the ledger but bar sales come to ${pounds(taken)} ${currency}`)
    }
    if (apart.length) return { state: 'failing' as const, sentence: `${apart.join('; ')}.`, remedy: 'A refund made from Payments rather than from the sale, or a correction posted to a bar account, does both. Compare Bar sales with the ledger before the period is closed.', to: '/console/bar/sales' }
    return { state: 'ok' as const, sentence: 'Bar income in the ledger agrees with bar sales, less their refunds.' }
  },
}
