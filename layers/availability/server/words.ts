// Dates and times as notices word them, in the theatre's language (core.locale.language), and
// instants as a local date and minutes past midnight, the shape the grids use.
import { useSetting } from '#kit'
import { localDateOf, localParts } from '#kit/clock'
import { clockOf } from '../shared/grid'

const HOUR_MINUTES = 60 // not-policy: minutes in an hour

/** An instant as its local date and the minutes past local midnight. */
export function localAt(ms: number, zone: string): { date: string, minute: number } {
  const p = localParts(ms, zone)
  return { date: localDateOf(ms, zone), minute: p.hour * HOUR_MINUTES + p.minute }
}

/** A local date in words, "12 March", or "Tuesday 12 March" with the weekday. */
export async function dayWords(date: string, weekday = false): Promise<string> {
  const locale = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  return new Intl.DateTimeFormat(locale, { weekday: weekday ? 'long' : undefined, day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${date}T12:00:00Z`))
}

/** A stretch of a local date in words, "Tuesday 12 March, 18:00 to 19:30". */
export async function slotWords(date: string, start: number, end: number): Promise<string> {
  return `${await dayWords(date, true)}, ${clockOf(start)} to ${clockOf(end)}`
}
