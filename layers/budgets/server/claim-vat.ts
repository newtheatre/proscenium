// VAT on claim items (BC-45, Finance F-A2): while the theatre is registered an item takes a tax code and
// the VAT within its amount; at approval the VAT goes to Finance's VAT on purchases and the net to the line.
import { refuse, useSetting } from '#kit'
import { listTaxCodes, vatIn, vatRates } from '#modules/finance'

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
