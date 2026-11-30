// Money as the companies screens and refusals quote it (rule M5).
import { refuse } from '#kit'

export const moneyWords = (minor: number, currency: string) => new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(minor / 100) // not-policy: minor units to units

/** Rule M5: the figure the screen showed; a different one refuses, quoting both. */
export function expectFigure(what: string, shown: number, actual: number, currency: string): void {
  if (shown !== actual) refuse('companies.settlement.balance-changed', `The ${what} is now ${moneyWords(actual, currency)}, not the ${moneyWords(shown, currency)} shown.`, { status: 409, remedy: 'Reload the settlement and check it again.' })
}
