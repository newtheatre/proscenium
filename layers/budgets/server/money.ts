// Figures for a spreadsheet, such as "40.00".

/** Minor units as a plain major figure for a spreadsheet, "40.00", in the currency's own digits. */
export function major(minor: number, currency: string): string {
  const digits = new Intl.NumberFormat('en-GB', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2 // not-policy: a currency's own digits
  return (minor / 10 ** digits).toFixed(digits) // not-policy: minor units to major
}
