// A gift's amount and date as the thanks email says them, in the theatre's own language.
import { moneyInWords, useSetting } from '#kit'

const language = async () => (await useSetting('core.locale.language') as string | null) ?? 'en-GB'

export async function dayWords(day: string): Promise<string> {
  // A local date has no time, so it is read at noon in UTC and no time zone moves it.
  return new Intl.DateTimeFormat(await language(), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
}

export async function wordsFor(amountMinor: number, currency: string, day: string): Promise<{ amount: string, date: string }> {
  return { amount: await moneyInWords(amountMinor, currency), date: await dayWords(day) }
}
