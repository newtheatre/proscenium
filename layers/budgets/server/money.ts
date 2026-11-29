// Money and dates in a message, such as "£40.00", in the theatre's language.
import { useSetting } from '#kit'

const language = async () => (await useSetting('core.locale.language') as string | null) ?? 'en-GB'

export async function formatMoney(minor: number, currency: string): Promise<string> {
  const locale = await language()
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 100) // not-policy: minor units to units; every currency offered has two decimals
}

/** A local date in a message, such as "13 December 2026". */
export async function formatDay(date: string): Promise<string> {
  return new Intl.DateTimeFormat(await language(), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}

/** Minor units as a plain major figure for a spreadsheet, "40.00", in the currency's own digits. */
export function major(minor: number, currency: string): string {
  const digits = new Intl.NumberFormat('en-GB', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2 // not-policy: a currency's own digits
  return (minor / 10 ** digits).toFixed(digits) // not-policy: minor units to major
}
