// A gift's amount and date as the thanks email says them, in the theatre's own language.
import { dayInLanguage, moneyInWords } from '#kit'

export async function wordsFor(amountMinor: number, currency: string, day: string): Promise<{ amount: string, date: string }> {
  return { amount: await moneyInWords(amountMinor, currency), date: await dayInLanguage(day) }
}
