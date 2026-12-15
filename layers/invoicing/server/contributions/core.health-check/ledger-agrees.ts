// I-40: Debtors' balance in the ledger is what invoices out leave outstanding, and Creditors' what
// bills do, a credit note's money still to give back taking away. A difference names the amount.
import { all, moneyFormatter } from '#kit'
import { balances } from '#modules/finance'

const SIDES = [
  { key: 'invoicing.receivable', direction: 'out', sign: 1, name: 'Debtors', what: 'invoices out' },
  { key: 'invoicing.payable', direction: 'in', sign: -1, name: 'Creditors', what: 'bills' },
] as const

export default {
  async check() {
    const ledger = await balances({ systemKeys: SIDES.map(s => s.key) })
    const owed = await all<{ direction: string, owed: number }>(
      "SELECT direction, sum(CASE kind WHEN 'credit_note' THEN allocated_minor - total_minor ELSE total_minor - allocated_minor END) AS owed FROM invoicing_invoices WHERE state = 'open' GROUP BY direction")
    const apart: string[] = []
    const money = await moneyFormatter()
    for (const side of SIDES) {
      const balance = ledger.filter(b => b.systemKey === side.key).reduce((n, b) => n + side.sign * b.balanceMinor, 0)
      const outstanding = owed.find(o => o.direction === side.direction)?.owed ?? 0
      if (balance !== outstanding) apart.push(`${side.name} is ${money(balance)} in the ledger but the ${side.what} outstanding come to ${money(outstanding)}`)
    }
    if (apart.length) return { state: 'failing' as const, sentence: `${apart.join('; ')}.`, remedy: 'Compare the open invoices and bills with the ledger before the period is closed.' }
    return { state: 'ok' as const, sentence: 'Debtors and Creditors in the ledger agree with the invoices and bills outstanding.' }
  },
}
