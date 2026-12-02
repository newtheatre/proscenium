// Money in the theatre's language, for refusals and messages that quote an amount.
import { useSetting } from '#kit'

/** A formatter for minor units in this currency; every currency sold here has two decimals. */
export async function moneyText(currency: string): Promise<(minor: number) => string> {
  const format = new Intl.NumberFormat((await useSetting('core.locale.language') as string | null) ?? 'en-GB', { style: 'currency', currency })
  return minor => format.format(minor / 100) // not-policy: minor units to units
}
