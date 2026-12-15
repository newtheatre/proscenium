// R6: the dates of a series from one of them on, or all not yet started, to another time or room. Each
// date keeps its day; a refused date is left out by the booker and keeps its time (R4).
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, theatreTimeZone, type Actor, type UnitView } from '#kit'
import { localDateOf } from '#kit/clock'
import { auditBookings, bookableFree, CLASH, requireBookable, type Bookable } from './bookings'
import { bookingEvents } from './db/schema'
import type { SeriesChangeInput } from './inputs'
import { occurrencesOn, ownSeries, requireSeries, type Occurrence } from './series'

interface Dated {
  id: string
  bookable_id: string
  purpose_id: string
  production_id: string | null
  booked_for: string
  starts_at: number
  ends_at: number
  state: 'confirmed' | 'requested'
}

export interface ChangedOccurrence extends Occurrence {
  bookingId: string
  was: 'confirmed' | 'requested'
}

type Ask = Omit<SeriesChangeInput, 'leaveOut'>

/** The live dates in scope: from the given one on, or every one not yet started. */
async function datesInScope(seriesId: string, fromId: string | null): Promise<Dated[]> {
  const at = nowMs()
  const from = fromId ? (await first<{ starts_at: number }>('SELECT starts_at FROM spaces_bookings WHERE id = ? AND series_id = ?', fromId, seriesId))?.starts_at : at
  if (from === undefined) refuse('spaces.series.not-in-series', 'That booking is not part of this series.', { status: 422 })
  const rows = await all<Dated>(`SELECT id, bookable_id, purpose_id, production_id, booked_for, starts_at, ends_at, state FROM spaces_bookings
    WHERE series_id = ? AND state IN ('confirmed', 'requested') AND starts_at > ? AND starts_at >= ? ORDER BY starts_at`, seriesId, at, from)
  if (!rows.length) refuse('spaces.series.empty', 'No date of this series is still to come.', { status: 422 })
  return rows
}

/** Every date in scope at its new time, each with what would happen to it. Writes nothing. */
export async function checkSeriesChange(actor: Actor, seriesId: string, input: Ask): Promise<{ occurrences: ChangedOccurrence[], needsDecision: boolean }> {
  await ownSeries(actor, await requireSeries(seriesId))
  const dates = await datesInScope(seriesId, input.from ?? null)
  const zone = await theatreTimeZone()
  const days = dates.map(d => localDateOf(d.starts_at, zone))
  const checked = await occurrencesOn(actor, days, input, (i, startsAt, endsAt) => {
    const d = dates[i]!
    return { bookableId: input.bookableId, purposeId: d.purpose_id, startsAt, endsAt, productionId: d.production_id, bookedFor: d.booked_for, overrideReason: null, replaces: d.id }
  })
  const occurrences = checked.map((o, i) => ({ ...o, bookingId: dates[i]!.id, was: dates[i]!.state }))
  return { occurrences, needsDecision: occurrences.some(o => o.was === 'confirmed' && o.outcome === 'request') }
}

interface Moving { id: string, s: number, e: number, os: number, oe: number, ob: string }

/**
 * R6 with X2 and X3: every date kept moves together or none does. A request, and a confirmed date
 * needing no decision, move in place, the confirmed ones carrying the clash predicate; a confirmed
 * date needing one keeps its time and is asked for again, and confirming the series frees the old time.
 */
export async function changeSeries(unit: UnitView, actor: Actor, seriesId: string, input: SeriesChangeInput): Promise<{ changed: number, requested: number }> {
  const waiting = await first(`SELECT 1 FROM spaces_bookings r JOIN spaces_bookings o ON o.id = r.replaces_id
    WHERE o.series_id = ? AND r.state = 'requested' LIMIT 1`, seriesId)
  if (waiting) refuse('spaces.booking.change-waiting', 'A change to this series is already waiting for a decision.', { status: 409, remedy: 'Withdraw it first.' })
  const { occurrences } = await checkSeriesChange(actor, seriesId, input)
  const skip = new Set(input.leaveOut)
  const kept = occurrences.filter(o => !skip.has(o.date))
  if (kept.some(o => o.outcome === 'refused'))
    refuse('spaces.series.clashes', 'Some dates cannot be moved.', { status: 409, remedy: 'Leave them out, or choose another time.' }) // not-policy: HTTP status
  if (!kept.length) refuse('spaces.series.empty', 'Every date has been left out.', { status: 422 })
  const bookable = await requireBookable(input.bookableId)
  const old = new Map((await all<{ id: string, bookable_id: string, starts_at: number, ends_at: number }>('SELECT id, bookable_id, starts_at, ends_at FROM spaces_bookings WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(kept.map(o => o.bookingId)))).map(r => [r.id, r]))
  const row = (o: ChangedOccurrence): Moving => {
    const was = old.get(o.bookingId)!
    return { id: o.bookingId, s: o.startsAt!, e: o.endsAt!, os: was.starts_at, oe: was.ends_at, ob: was.bookable_id }
  }
  const at = nowMs()
  const by = actor.accountId ?? null
  const asking = kept.filter(o => o.was === 'confirmed' && o.outcome === 'request').map(row)
  for (const was of ['confirmed', 'requested'] as const)
    moveDates(unit, bookable, kept.filter(o => o.was === was && !(was === 'confirmed' && o.outcome === 'request')).map(row), { was, by, at })
  askAgain(unit, asking, { bookable, seriesId, by: by!, at })
  const moved = kept.length - asking.length
  const rest = await first('SELECT 1 FROM spaces_bookings WHERE series_id = ? AND state IN (\'confirmed\', \'requested\') AND id NOT IN (SELECT value FROM json_each(?)) LIMIT 1', seriesId, JSON.stringify(kept.map(o => o.bookingId)))
  if (!asking.length && !rest)
    unit.add(sql`UPDATE spaces_booking_series SET bookable_id = ${bookable.id}, starts_local = ${input.startsLocal}, length_minutes = ${input.lengthMinutes}, updated_at = ${at} WHERE id = ${seriesId}`)
  return { changed: moved, requested: asking.length }
}

/** Dates moved in place in one statement, from the time and room they were read at. Confirmed ones carry C2. */
function moveDates(unit: UnitView, bookable: Bookable, rows: Moving[], move: { was: 'confirmed' | 'requested', by: string | null, at: number }): void {
  if (!rows.length) return
  const guard = move.was === 'confirmed' ? bookableFree(bookable, sql`j.s`, sql`j.e`, sql`spaces_bookings.id`) : sql`1`
  unit.add(sql`UPDATE spaces_bookings SET bookable_id = ${bookable.id}, starts_at = j.s, ends_at = j.e, updated_at = ${move.at}
    FROM (SELECT json_extract(value, '$.id') AS id, json_extract(value, '$.s') AS s, json_extract(value, '$.e') AS e, json_extract(value, '$.os') AS os, json_extract(value, '$.ob') AS ob
      FROM json_each(${JSON.stringify(rows)})) j
    WHERE spaces_bookings.id = j.id AND spaces_bookings.state = ${move.was} AND spaces_bookings.starts_at = j.os AND spaces_bookings.bookable_id = j.ob AND ${guard}`)
    .expect(rows.length, move.was === 'confirmed' ? { ...CLASH, remedy: 'Check the dates again.' } : { code: 'spaces.series.moved', reason: 'A date of the series changed just now.', remedy: 'Reload it.' })
  unit.insertSet(bookingEvents, rows.map(r => ({ bookingId: r.id, kind: 'changed', actor: move.by, at: move.at, detail: { fromBookableId: r.ob, toBookableId: bookable.id, fromStartsAt: r.os, fromEndsAt: r.oe, toStartsAt: r.s, toEndsAt: r.e } })))
  auditBookings(unit, rows.map(r => r.id), 'changed')
  if (move.was === 'confirmed') unit.announce('spaces.booking.changed', rows.map(r => ({
    payload: { bookingId: r.id, bookableId: bookable.id, oldBookableId: r.ob, oldStartsAt: r.os, oldEndsAt: r.oe, startsAt: r.s, endsAt: r.e },
    record: ['spaces.booking', r.id] as const,
  })))
}

/** X3 for a set: one request per date, each replacing it and in the same series, so the series is decided at once (A7). */
function askAgain(unit: UnitView, rows: Moving[], to: { bookable: Bookable, seriesId: string, by: string, at: number }): void {
  const { bookable, seriesId, by, at } = to
  if (!rows.length) return
  const made = rows.map(r => ({ ...r, nid: newId('bkg') }))
  unit.add(sql`INSERT INTO spaces_bookings (id, bookable_id, purpose_id, tier, series_id, starts_at, ends_at, state, booked_for, requested_by, production_id,
      origin_type, origin_id, title, notes, attendees, replaces_id, bumps, late_cancel, no_show, created_at, updated_at)
    SELECT j.nid, ${bookable.id}, b.purpose_id, p.tier, ${seriesId}, j.s, j.e, 'requested', b.booked_for, ${by}, b.production_id,
      b.origin_type, b.origin_id, b.title, b.notes, b.attendees, b.id, 0, 0, 0, ${at}, ${at}
    FROM (SELECT json_extract(value, '$.nid') AS nid, json_extract(value, '$.id') AS id, json_extract(value, '$.s') AS s, json_extract(value, '$.e') AS e FROM json_each(${JSON.stringify(made)})) j
    JOIN spaces_bookings b ON b.id = j.id AND b.state = 'confirmed' JOIN spaces_purposes p ON p.id = b.purpose_id`)
    .expect(rows.length, { code: 'spaces.series.moved', reason: 'A date of the series changed just now.', remedy: 'Reload it.' })
  unit.insertSet(bookingEvents, made.map(r => ({ bookingId: r.nid, kind: 'requested', actor: by, at })))
  auditBookings(unit, made.map(r => r.nid), 'requested', true)
  unit.announce('spaces.booking.requested', made.map(r => ({
    payload: { bookingId: r.nid, bookableId: bookable.id, startsAt: r.s, endsAt: r.e, seriesId },
    record: ['spaces.booking', r.nid] as const,
  })))
}
