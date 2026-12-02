// Local dates in the theatre's time zone (R7). The zone is unset until setup, and until then no
// theatre date is computed: a caller gets a refusal rather than a date in the wrong zone.
import { nowMs, localDateOf, localParts } from './clock'
import { Refusal } from './refusal'
import { useSetting } from './settings-store'

/**
 * What to do about a missing time zone, in the refusal every caller gives (core.locale.time-zone-unset).
 * A screen showing that refusal links to the setting for those who may change it.
 */
export const TIME_ZONE_REMEDY = 'An admin sets it in Admin, on the Theatre page.'

/** The theatre's time zone; refuses while setup has not set it. */
export async function theatreTimeZone(): Promise<string> {
  const zone = await useSetting('core.locale.time-zone') as string | null
  if (!zone) throw new Refusal('core.locale.time-zone-unset', "The theatre's time zone has not been set yet.", { status: 409, remedy: TIME_ZONE_REMEDY })
  return zone
}

/** Today's date where the theatre is, YYYY-MM-DD. */
export async function today(): Promise<string> {
  return localDateOf(nowMs(), await theatreTimeZone())
}

/** The theatre's local date of an instant, YYYY-MM-DD. */
export async function localDate(at: number | Date = nowMs()): Promise<string> {
  return localDateOf(typeof at === 'number' ? at : at.getTime(), await theatreTimeZone())
}

const pad = (n: number) => String(n).padStart(2, '0')

/** An instant in the theatre's time for a message, such as "14 March 2027 at 19:30". */
export async function momentInWords(at: number): Promise<string> {
  const zone = await theatreTimeZone()
  const p = localParts(at, zone)
  return `${dayInWords(localDateOf(at, zone))} at ${pad(p.hour)}:${pad(p.minute)}`
}

/** A local date in words for a message, such as "14 March 2027". */
export function dayInWords(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d))
}

/** A local date in words in the theatre's language, for a message or a document: "14 March 2027". */
export async function dayInLanguage(date: string): Promise<string> {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const language = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  return new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d))
}
