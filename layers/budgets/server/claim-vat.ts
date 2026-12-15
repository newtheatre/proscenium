// VAT on claim items (BC-45, Finance F-A2): while the theatre is registered an item takes a tax code and
// the VAT within its amount; at approval the VAT goes to Finance's VAT on purchases and the net to the line.
import { all, refuse, useSetting } from '#kit'
import { ledgerRangeOf, listTaxCodes, settlementsIn, vatIn, vatRates, type VatLine } from '#modules/finance'

/** The codes an item may take, with their rates; none while the theatre is not registered for VAT. */
export async function claimTaxCodes(): Promise<{ code: string, label: string, rateBp: number }[]> {
  if (await useSetting('finance.tax.registered') !== true) return []
  return (await listTaxCodes({ activeOnly: true })).filter(c => c.code !== 'none').map(c => ({ code: c.code, label: c.label, rateBp: c.rateBasisPoints }))
}

/** An item's code and VAT, worked out at the code's rate when none was typed; never more than the rate allows. */
export async function itemTax(input: { amountMinor: number, taxCode?: string | null, taxMinor?: number | null }): Promise<{ taxCode: string, taxMinor: number }> {
  const code = input.taxCode ?? 'none'
  if (code === 'none') return { taxCode: 'none', taxMinor: 0 }
  const rates = await vatRates()
  if (!rates.size) refuse('budgets.claim.vat-off', 'The theatre is not registered for VAT, so an item takes no tax code.', { status: 422, fields: { taxCode: 'budgets.claim.vat-off' } })
  const rate = rates.get(code)
  if (rate === undefined) refuse('budgets.claim.tax-code', 'Choose one of the tax codes offered.', { status: 422, fields: { taxCode: 'budgets.claim.tax-code' } })
  const most = vatIn(input.amountMinor, rate!) + (rate ? 1 : 0) // not-policy: a penny either way for the receipt's rounding
  const taxMinor = input.taxMinor ?? vatIn(input.amountMinor, rate!)
  if (taxMinor > most) refuse('budgets.claim.tax-over', 'That is more VAT than the code\'s rate allows on this amount.', { status: 422, fields: { taxMinor: 'budgets.claim.tax-over' } })
  return { taxCode: code, taxMinor }
}

/** The VAT within what was approved of an item: all of it for the whole item, its share, rounded down, for part. */
export const approvedVat = (item: { amountMinor: number, taxMinor: number }, approvedMinor: number): number =>
  approvedMinor >= item.amountMinor ? item.taxMinor : Math.floor(item.taxMinor * approvedMinor / item.amountMinor)

/** What each claim paid in the days `from` to `to`, by the payment's posting: through Payments or recorded paid outside. */
async function paidIn(from: string, to: string): Promise<Map<string, number>> {
  const paid = await settlementsIn(await ledgerRangeOf(from, to), { module: 'budgets', systemKey: 'budgets.claims-payable' }, 'disbursement')
  const viaPayments = paid.filter(p => p.source.type === 'payments.disbursement').map(p => p.source.id)
  const events = viaPayments.length
    ? await all<{ d: string, c: string }>("SELECT disbursement_id AS d, claim_id AS c FROM budgets_claim_events WHERE action = 'paid' AND disbursement_id IN (SELECT value FROM json_each(?))", JSON.stringify(viaPayments))
    : []
  const claimOf = new Map(events.map(e => [e.d, e.c]))
  const out = new Map<string, number>()
  for (const p of paid) {
    const claim = p.source.type === 'budgets.claim' ? p.source.id : claimOf.get(p.source.id)
    if (claim) out.set(claim, (out.get(claim) ?? 0) + p.amountMinor)
  }
  return out
}

/** Ruling R8, cash accounting: each payment of a claim counts its share of the approved items' net and VAT, by code. */
export async function paidVat(from: string, to: string): Promise<VatLine[]> {
  const paid = await paidIn(from, to)
  if (!paid.size) return []
  const items = await all<{ claimId: string, code: string, amountMinor: number, taxMinor: number, approvedMinor: number, claimMinor: number }>(
    `SELECT i.claim_id AS claimId, i.tax_code AS code, i.amount_minor AS amountMinor, i.tax_minor AS taxMinor, i.approved_minor AS approvedMinor, c.approved_minor AS claimMinor
      FROM budgets_claim_items i JOIN budgets_claims c ON c.id = i.claim_id
      WHERE i.claim_id IN (SELECT value FROM json_each(?)) AND i.tax_code <> 'none' AND i.approved_minor > 0 AND c.approved_minor > 0`, JSON.stringify([...paid.keys()]))
  const approved = new Map<string, { claimId: string, code: string, claimMinor: number, netMinor: number, taxMinor: number }>()
  for (const item of items) {
    const key = `${item.claimId} ${item.code}`
    const sum = approved.get(key) ?? { claimId: item.claimId, code: item.code, claimMinor: item.claimMinor, netMinor: 0, taxMinor: 0 }
    const vat = approvedVat(item, item.approvedMinor)
    approved.set(key, { ...sum, netMinor: sum.netMinor + item.approvedMinor - vat, taxMinor: sum.taxMinor + vat })
  }
  const lines = new Map<string, VatLine>()
  for (const a of approved.values()) {
    const share = paid.get(a.claimId)! / a.claimMinor
    const line = lines.get(a.code) ?? { code: a.code, netMinor: 0, taxMinor: 0 }
    lines.set(a.code, { code: a.code, netMinor: line.netMinor + Math.round(a.netMinor * share), taxMinor: line.taxMinor + Math.round(a.taxMinor * share) })
  }
  return [...lines.values()]
}
