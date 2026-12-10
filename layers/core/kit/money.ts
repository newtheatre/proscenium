// Money in the theatre's language for a refusal, a message or a document: "£12.50", never 1250.
import { minorFormatter } from './formats'
import { useSetting } from './settings-store'

/** A formatter for minor units in a currency (the theatre's when none is given), for a loop of figures. */
export async function moneyFormatter(currency?: string): Promise<(minor: number) => string> {
  const language = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  return minorFormatter(currency ?? await useSetting('core.locale.currency') as string, language)
}

/** One amount in minor units as the theatre writes it, such as "£12.50". */
export async function moneyInWords(minor: number, currency?: string): Promise<string> {
  return (await moneyFormatter(currency))(minor)
}
