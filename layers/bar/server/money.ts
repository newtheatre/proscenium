// Figures a refusal quotes, as money rather than bare minor units (decision 0004).
import { useSetting } from '#kit'

/** An amount in the theatre's currency, as its language writes it. */
export async function sayMoney(minor: number): Promise<string> {
  const locale = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  const currency = await useSetting('core.locale.currency') as string
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 100) // not-policy: minor units to units
}
