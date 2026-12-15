// The public timetable (part 3, TT-1 to TT-8): a festival by its season's address, its home, one
// day's performances by column, and what is on now and next. Nothing here writes.
import { all, can, first, nowMs, refuse, theatreTimeZone, today, useSetting } from '#kit'
import { localParts } from '#kit/clock'
import type { Actor } from '#kit'
import { publicWordingFor } from '#modules/core'
import { withDetails } from './details'
import { daysOf } from './festivals'
import { mapOf } from './map'
import { timing } from '../shared/festival'
import type { FestivalState } from '../shared/festival'
import { nowAndNext, openingDay, OTHER } from '../shared/timetable'
import type { FestivalHome, NowAndNext, TimetableColumn, TimetableEntry } from '../shared/timetable'

interface Found { id: string, seasonId: string, state: FestivalState, info: string | null, slug: string, name: string, startsOn: string, endsOn: string, travelMinutes: number | null, preview: boolean }

const DAY_MINUTES = 1440 // not-policy: minutes in a day
const HOUR = 60 // not-policy: minutes in an hour
const MINUTE_SECONDS = 60 // not-policy: seconds in a minute
const NOT_FOUND = () => refuse('core.not-found', 'There is nothing here.', { status: 404 })

/** TT-1: an announced or archived festival for everyone; a draft one only for holders of preview. */
export async function festivalBySlug(slug: string, actor: Actor): Promise<Found> {
  const row = await first<Omit<Found, 'preview'>>(`SELECT f.id, f.season_id AS seasonId, f.state, f.info, f.travel_minutes AS travelMinutes, s.slug, s.name, s.starts_on AS startsOn, s.ends_on AS endsOn
    FROM festival_festivals f JOIN core_seasons s ON s.id = f.season_id WHERE s.slug = ?`, slug)
  if (!row) NOT_FOUND()
  if (row!.state !== 'draft') return { ...row!, preview: false }
  if (!(await can(actor, 'festival.timetable.preview', ['core.season', row!.seasonId])).allowed) NOT_FOUND()
  return { ...row!, preview: true }
}

/** FS-6: a day outside the season's dates is left out of the timetable. */
async function daysInside(f: Found) {
  return (await daysOf(f.id)).filter(d => d.operatingDay >= f.startsOn && d.operatingDay <= f.endsOn)
}

/** The shown columns in order, then "Other venues", whose label the page gives. */
export async function columnsShown(festivalId: string): Promise<TimetableColumn[]> {
  const rows = await all<TimetableColumn>(`SELECT c.space_id AS id, coalesce(c.short_label, s.name) AS label, c.colour
    FROM festival_columns c JOIN core_spaces s ON s.id = c.space_id WHERE c.festival_id = ? AND c.shown = 1 ORDER BY c.sort`, festivalId)
  return [...rows, { id: OTHER, label: '', colour: null }]
}

export async function festivalHome(f: Found): Promise<FestivalHome> {
  const [days, columns, wording, timeZone, on, travel, map] = await Promise.all([daysInside(f), columnsShown(f.id), publicWordingFor(f.seasonId), theatreTimeZone(), today(), useSetting('festival.plan.travel-time'), mapOf(f.id)])
  const { running, over } = timing(days, on)
  const travelMs = (f.travelMinutes === null ? Number(travel) : f.travelMinutes * MINUTE_SECONDS) * 1000 // not-policy: seconds to milliseconds
  return { id: f.id, map, slug: f.slug, name: f.name, startsOn: f.startsOn, endsOn: f.endsOn, info: f.info, state: f.state, running, over, preview: f.preview, travelMs, days, opensOn: openingDay(days, on), columns, wording, timeZone }
}

interface EntryRow extends Omit<TimetableEntry, 'dropIn' | 'cancelled'> { dropIn: number, cancelled: number }

/** TT-2: scheduled performances of published productions in the season, on these operating days. */
async function entriesOn(f: Found, days: readonly string[]): Promise<TimetableEntry[]> {
  const cancelled = await useSetting('public-site.listing.cancelled-visible') ? ', \'cancelled\'' : ''
  const rows = await all<EntryRow>(`SELECT p.id, pr.slug AS productionSlug, pr.title, t.label AS category, p.starts_at AS startsAt, p.ends_at AS endsAt,
      p.doors_at AS doorsAt, p.shape = 'drop-in' AS dropIn, p.state = 'cancelled' AS cancelled, coalesce(c.space_id, '${OTHER}') AS "column", s.name AS space, p.venue_id AS venueId, p.operating_day AS day
    FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN core_spaces s ON s.id = p.space_id
      LEFT JOIN core_terms t ON t.id = pr.category_term_id
      LEFT JOIN festival_columns c ON c.festival_id = ?1 AND c.space_id = p.space_id AND c.shown = 1
    WHERE pr.season_id = ?2 AND pr.state IN ('published', 'cancelled') AND pr.listed = 1
      AND p.operating_day IN (SELECT value FROM json_each(?3)) AND p.state IN ('scheduled', 'completed'${cancelled})
    ORDER BY p.starts_at, lower(pr.title), p.id`, f.id, f.seasonId, JSON.stringify(days))
  return rows.map(r => ({ ...r, dropIn: !!r.dropIn, cancelled: !!r.cancelled }))
}

/** Every performance on the festival's days, for My plan (P5). */
export async function allOf(f: Found): Promise<{ entries: TimetableEntry[] }> {
  return { entries: await entriesOn(f, (await daysInside(f)).map(d => d.operatingDay)) }
}

/** One festival day's performances; a date that is not one of its days answers not found. */
export async function dayOf(f: Found, date: string): Promise<{ day: string, entries: TimetableEntry[] }> {
  if (!(await daysInside(f)).some(d => d.operatingDay === date)) NOT_FOUND()
  const zone = await theatreTimeZone()
  const minute = (at: number) => {
    const p = localParts(at, zone)
    const day = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
    return (day === date ? 0 : DAY_MINUTES) + p.hour * HOUR + p.minute
  }
  const entries = await withDetails((await entriesOn(f, [date])).map(e => ({ ...e, from: minute(e.startsAt), until: minute(e.endsAt) })))
  return { day: date, entries }
}

/** TT-5: each column's now and next, across today and the day before (a show past midnight). */
export async function nowOf(f: Found): Promise<{ at: number, columns: NowAndNext[] }> {
  const at = nowMs()
  const [days, columns, windowMs] = await Promise.all([daysInside(f), columnsShown(f.id), useSetting('festival.timetable.next-window')])
  const entries = await entriesOn(f, days.map(d => d.operatingDay))
  return { at, columns: nowAndNext(columns, entries, at, Number(windowMs) * 1000) } // not-policy: seconds to milliseconds
}
