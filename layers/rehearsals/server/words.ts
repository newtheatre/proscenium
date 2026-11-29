// What a message says about a call: its production, its name, when and where, in the theatre's time
// zone and language.
import { first, theatreTimeZone, useSetting } from '#kit'
import { placeOf } from '#modules/core'

export interface CallWords { production: string, slug: string, call: string, when: string, room: string }

export async function callWords(callId: string): Promise<CallWords> {
  const row = (await first<{ production: string, slug: string, title: string | null, kind: string, starts_at: number, ends_at: number, room: string | null, space: string | null, venue: string | null, place: string | null }>(
    `SELECT p.title AS production, p.slug, c.title, t.label AS kind, c.starts_at, c.ends_at, k.name AS room, s.name AS space, v.name AS venue, c.place
      FROM rehearsals_calls c JOIN core_productions p ON p.id = c.production_id JOIN core_terms t ON t.id = c.kind_term_id
      LEFT JOIN spaces_bookables k ON k.id = c.bookable_id LEFT JOIN core_spaces s ON s.id = k.space_id LEFT JOIN core_venues v ON v.id = s.venue_id WHERE c.id = ?`, callId))!
  const when = await spanWords(row.starts_at, row.ends_at)
  return {
    production: row.production,
    slug: row.slug,
    call: row.title ?? row.kind,
    when,
    room: row.space && row.venue ? placeOf(row.space, row.venue) : row.room ?? row.place ?? '',
  }
}

async function formats() {
  const [language, timeZone] = await Promise.all([useSetting('core.locale.language') as Promise<string | null>, theatreTimeZone()])
  const as = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(language ?? 'en-GB', { ...options, timeZone })
  return { day: as({ weekday: 'long', day: 'numeric', month: 'long' }), clock: as({ timeStyle: 'short' }) }
}

/** "Tuesday 8 December, 19:00 to 22:00" in the theatre's zone and language. */
async function spanWords(from: number, to: number): Promise<string> {
  const { day, clock } = await formats()
  return `${day.format(from)}, ${clock.format(from)} to ${clock.format(to)}`
}

/** "19:30" in the theatre's zone and language. */
export async function clockWords(at: number): Promise<string> {
  return (await formats()).clock.format(at)
}

/** "Thursday 3 December" for a local date. */
export async function dateWords(date: string): Promise<string> {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat((await useSetting('core.locale.language') as string | null) ?? 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d))
}
