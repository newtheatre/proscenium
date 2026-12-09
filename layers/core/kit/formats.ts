// Dates and money in words, pure: no setting is read here, so the settings kit can format a value
// without importing the settings store. dates.ts and money.ts add the theatre's own language and currency.

/** A local date in words for a message, such as "14 March 2027". */
export function dayInWords(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d))
}

/** A formatter for minor units in a currency and language, each currency with its own minor digits. */
export function minorFormatter(currency: string, language = 'en-GB'): (minor: number) => string {
  const format = new Intl.NumberFormat(language, { style: 'currency', currency })
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2 // not-policy: a currency's own minor digits
  return minor => format.format(minor / 10 ** digits)
}
