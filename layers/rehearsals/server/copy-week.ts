// Copy week (P1; RH-16): a week's calls made again a week later as drafts, each through makeCall, so
// every rule runs, each room gets a booking request of its own and the warnings come back.
import { all, refuse, theatreTimeZone, type Actor, type UnitView } from '#kit'
import { instantOfLocal, localDateOf, localParts, previousDate } from '#kit/clock'
import { makeCall } from './calls'
import { activeSchedule } from './schedules'
import { boundsOf } from './sheets'
import type { CallWarning } from '../shared/warnings'

const WEEK = 7 // not-policy: the days of a week
const clock = (n: number) => String(n).padStart(2, '0')

interface Row { id: string, kind_term_id: string, title: string | null, starts_at: number, ends_at: number, bookable_id: string | null, place: string | null, notes: string | null, private_notes: string | null }

/** Copies the calls starting in the seven local days from `from`, leaving out cancelled ones. */
export async function copyWeek(unit: UnitView, actor: Actor, productionId: string, from: string): Promise<{ copied: number, callIds: string[], warnings: CallWarning[] }> {
  const schedule = await activeSchedule(productionId)
  const { from: start, to: end } = await boundsOf({ coversFrom: from, coversTo: previousDate(from, 1 - WEEK) })
  const inWeek = 'SELECT id FROM rehearsals_calls WHERE schedule_id = ? AND starts_at >= ? AND starts_at < ? AND state IN (\'draft\', \'published\', \'done\')'
  const calls = await all<Row>(`SELECT id, kind_term_id, title, starts_at, ends_at, bookable_id, place, notes, private_notes FROM rehearsals_calls WHERE id IN (${inWeek}) ORDER BY starts_at, id`, schedule.id, start, end)
  if (!calls.length) refuse('rehearsals.copy.empty', 'There are no calls in this week to copy.', { status: 422, remedy: 'Choose a week that has calls.' })
  const units = await all<{ call_id: string, unit_id: string, at_local: string | null }>(`SELECT call_id, unit_id, at_local FROM rehearsals_call_units WHERE call_id IN (${inWeek}) ORDER BY call_id, sort`, schedule.id, start, end)
  const people = await all<{ call_id: string, account_id: string, from_at: number | null, until_at: number | null }>(
    `SELECT call_id, account_id, from_at, until_at FROM rehearsals_call_people WHERE call_id IN (${inWeek}) AND (source = 'added' OR from_at IS NOT NULL OR until_at IS NOT NULL) ORDER BY call_id, account_id`, schedule.id, start, end)
  const zone = await theatreTimeZone()
  // The same local time a week on, so a change of the clocks between the two weeks keeps the hour.
  const later = (at: number) => {
    const p = localParts(at, zone)
    return instantOfLocal(previousDate(localDateOf(at, zone), -WEEK), `${clock(p.hour)}:${clock(p.minute)}`, zone)
  }
  const callIds: string[] = []
  const warnings: CallWarning[] = []
  for (const c of calls) {
    const made = await makeCall(unit, actor, {
      productionId, kindTermId: c.kind_term_id, title: c.title, startsAt: later(c.starts_at), endsAt: later(c.ends_at),
      bookableId: c.bookable_id, place: c.place, notes: c.notes, privateNotes: c.private_notes,
      units: units.filter(u => u.call_id === c.id).map(u => ({ unitId: u.unit_id, atLocal: u.at_local })),
      people: people.filter(p => p.call_id === c.id).map(p => ({ accountId: p.account_id, fromAt: p.from_at === null ? null : later(p.from_at), untilAt: p.until_at === null ? null : later(p.until_at) })),
    })
    callIds.push(made.callId)
    warnings.push(...made.warnings)
  }
  unit.audit({ action: 'create', record: ['rehearsals.schedule', schedule.id], detail: { copiedWeek: from, copied: calls.length } })
  return { copied: calls.length, callIds, warnings }
}
