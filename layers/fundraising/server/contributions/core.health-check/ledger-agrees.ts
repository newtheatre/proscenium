// The gifts received, less what went back, are what the ledger holds on the Donations account of every
// fund, as Reports reads both. A difference names the amounts (R5).
import { all } from '#kit'
import { balances } from '#modules/finance'

const pounds = (minor: number) => (minor / 100).toFixed(2) // not-policy: pence to pounds

export default {
  async check() {
    const ledger = await balances({ systemKeys: ['fundraising.donations'] })
    const gifts = await all<{ currency: string, kept: number }>(
      "SELECT currency, sum(amount_minor - refunded_minor) AS kept FROM fundraising_donations WHERE state IN ('received', 'refunded') GROUP BY currency")
    const apart: string[] = []
    for (const currency of new Set([...ledger.map(b => b.currency), ...gifts.map(g => g.currency)])) {
      const inLedger = -ledger.filter(b => b.currency === currency).reduce((n, b) => n + b.balanceMinor, 0)
      const kept = Number(gifts.find(g => g.currency === currency)?.kept ?? 0)
      if (inLedger !== kept) apart.push(`Donations are ${pounds(inLedger)} ${currency} in the ledger but the gifts received come to ${pounds(kept)} ${currency}`)
    }
    if (apart.length) return { state: 'failing' as const, sentence: `${apart.join('; ')}.`, remedy: 'A correction posted to a Donations account does this. Compare the gifts with the ledger before the period is closed.', to: '/console/fundraising/donations' }
    return { state: 'ok' as const, sentence: 'Donations in the ledger agree with the gifts received, less what went back.' }
  },
}
