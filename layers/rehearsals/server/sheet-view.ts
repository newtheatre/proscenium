// The printable call sheet (P6; RH-35): an issued sheet's window as it stands now, every published,
// cancelled or finished call in time order with its running order and who is called; never private notes.
import { sql } from 'drizzle-orm'
import { first, refuse, useDb } from '#kit'
import { placeOf } from '#modules/core'
import { getSchedule } from './schedules'
import { boundsOf } from './sheets'
import type { CallState } from '../shared/states'

export interface PrintedCall {
  id: string
  kind: string
  title: string | null
  startsAt: number
  endsAt: number
  place: string
  state: CallState
  notes: string | null
  cancelNote: string | null
  units: { label: string, name: string | null, atLocal: string | null }[]
  people: { name: string, fromAt: number | null, untilAt: number | null }[]
}
export interface PrintedSheet {
  production: { id: string, title: string, slug: string }
  sheet: { number: number, coversFrom: string, coversTo: string, message: string | null, issuedAt: number }
  calls: PrintedCall[]
}

interface SheetRow { number: number, covers_from: string, covers_to: string, message: string | null, issued_at: number, title: string, slug: string }
interface CallRow { id: string, kind: string, title: string | null, starts_at: number, ends_at: number, space: string | null, venue: string | null, room: string | null, place: string | null, state: CallState, notes: string | null, cancel_note: string | null }

/** Sheet `number` of the production's schedule, refused as not found when it was never issued. */
export async function printedSheet(productionId: string, number: number): Promise<PrintedSheet> {
  const schedule = await getSchedule(productionId) ?? refuse('core.not-found', 'There is no such call sheet.', { status: 404 })
  const sheet = await first<SheetRow>(`SELECT s.number, s.covers_from, s.covers_to, s.message, s.issued_at, pr.title, pr.slug FROM rehearsals_sheets s
    JOIN rehearsals_schedules r ON r.id = s.schedule_id JOIN core_productions pr ON pr.id = r.production_id WHERE s.schedule_id = ? AND s.number = ?`, schedule.id, number)
  ?? refuse('core.not-found', 'There is no such call sheet.', { status: 404 })
  const { from, to } = await boundsOf({ coversFrom: sheet.covers_from, coversTo: sheet.covers_to })
  const inWindow = sql`c.schedule_id = ${schedule.id} AND c.starts_at >= ${from} AND c.starts_at < ${to} AND c.state IN ('published', 'cancelled', 'done')`
  const db = useDb()
  const [calls, units, people] = await Promise.all([
    db.all<CallRow>(sql`SELECT c.id, t.label AS kind, c.title, c.starts_at, c.ends_at, s.name AS space, v.name AS venue, k.name AS room, c.place, c.state, c.notes, c.cancel_note
      FROM rehearsals_calls c JOIN core_terms t ON t.id = c.kind_term_id
        LEFT JOIN spaces_bookables k ON k.id = c.bookable_id LEFT JOIN core_spaces s ON s.id = k.space_id LEFT JOIN core_venues v ON v.id = s.venue_id
      WHERE ${inWindow} ORDER BY c.starts_at, c.id`),
    db.all<{ call_id: string, label: string, name: string | null, at_local: string | null }>(sql`SELECT cu.call_id, u.label, u.name, cu.at_local
      FROM rehearsals_call_units cu JOIN rehearsals_units u ON u.id = cu.unit_id WHERE cu.call_id IN (SELECT c.id FROM rehearsals_calls c WHERE ${inWindow}) ORDER BY cu.call_id, cu.sort`),
    db.all<{ call_id: string, name: string, from_at: number | null, until_at: number | null }>(sql`SELECT p.call_id, a.name, p.from_at, p.until_at
      FROM rehearsals_call_people p JOIN core_accounts a ON a.id = p.account_id WHERE p.call_id IN (SELECT c.id FROM rehearsals_calls c WHERE ${inWindow}) ORDER BY p.call_id, a.name, a.id`),
  ])
  return {
    production: { id: productionId, title: sheet.title, slug: sheet.slug },
    sheet: { number: sheet.number, coversFrom: sheet.covers_from, coversTo: sheet.covers_to, message: sheet.message, issuedAt: sheet.issued_at },
    calls: calls.map(c => ({
      id: c.id, kind: c.kind, title: c.title, startsAt: c.starts_at, endsAt: c.ends_at,
      place: c.space && c.venue ? placeOf(c.space, c.venue) : c.room ?? c.place ?? '', state: c.state, notes: c.notes, cancelNote: c.cancel_note,
      units: units.filter(u => u.call_id === c.id).map(u => ({ label: u.label, name: u.name, atLocal: u.at_local })),
      people: people.filter(p => p.call_id === c.id).map(p => ({ name: p.name, fromAt: p.from_at, untilAt: p.until_at })),
    })),
  }
}

/** The sheets a schedule has issued, newest first, for the planner's list. */
export async function sheetsOf(scheduleId: string): Promise<{ number: number, coversFrom: string, coversTo: string, issuedAt: number }[]> {
  const rows = await useDb().all<{ number: number, covers_from: string, covers_to: string, issued_at: number }>(
    sql`SELECT number, covers_from, covers_to, issued_at FROM rehearsals_sheets WHERE schedule_id = ${scheduleId} ORDER BY number DESC`)
  return rows.map(r => ({ number: r.number, coversFrom: r.covers_from, coversTo: r.covers_to, issuedAt: r.issued_at }))
}
