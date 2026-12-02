// What the ledger's reads share: only sealed postings count, and a figure goes out in major units.

/** SQL on `finance_postings p`: the posting has its seal, so all its entries are written. */
export const SEALED = 'EXISTS (SELECT 1 FROM finance_seals s WHERE s.posting_id = p.id)'

/** SQL on `finance_entries e`: debits then credits, each a positive figure. */
export const DEBITS_AND_CREDITS = `coalesce(sum(CASE WHEN e.amount_minor > 0 THEN e.amount_minor END), 0) AS debits,
  coalesce(sum(CASE WHEN e.amount_minor < 0 THEN -e.amount_minor END), 0) AS credits`

/** Minor units as a plain major figure for a file, "40.00", in the currency's own digits. */
export function major(minor: number, currency: string): string {
  const digits = new Intl.NumberFormat('en-GB', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2 // not-policy: a currency's own digits
  return (minor / 10 ** digits).toFixed(digits) // not-policy: minor units to major
}
