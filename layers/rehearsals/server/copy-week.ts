// Copy week (P1; RH-16): a week's calls made again a week later as drafts, each through makeCall, so
// every rule runs, each room gets a booking request of its own and the warnings come back.
import { all, nowMs, refuse, theatreTimeZone, type Actor, type UnitView } from '#kit'
import { instantOfLocal, localDateOf, localParts, previousDate } from '#kit/clock'
import { listTeam } from '#modules/productions'
import { makeCall } from './calls'
import { activeSchedule } from './schedules'
import { boundsOf } from './sheets'
import type { CallWarning } from '../shared/warnings'

const WEEK = 7 // not-policy: the days of a week
const clock = (n: number) => String(n).padStart(2, '0')

interface Row { id: string, kind_term_id: string, title: string | null, starts_at: number, ends_at: number, bookable_id: string | null, place: string | null, notes: string | null, private_notes: string | null }

/** What a copy left out: calls whose copy would already have started, cut units and people no longer on the team. */
export interface CopySkipped { started: number, units: number, people: number }

/**
 * Copies the calls starting in the seven local days from `from`, leaving out cancelled ones. A call
 * whose copy would already have started is skipped, and so are cut units and people who have left.
 */
export async function copyWeek(unit: UnitView, actor: Actor, productionId: string, from: string): Promise<{ copied: number, skipped: CopySkipped, callIds: string[], warnings: CallWarning[] }> {
  const schedule = await activeSchedule(productionId)
  const { from: start, to: end } = await boundsOf({ coversFrom: from, coversTo: previousDate(from, 1 - WEEK) })
  const inWeek = 'SELECT id FROM rehearsals_calls WHERE schedule_id = ? AND starts_at >= ? AND starts_at < ? AND state IN (\'draft\', \'published\', \'done\')'
  const calls = await all<Row>(`SELECT id, kind_term_id, title, starts_at, ends_at, bookable_id, place, notes, private_notes FROM rehearsals_calls WHERE id IN (${inWeek}) ORDER BY starts_at, id`, schedule.id, start, end)
  if (!calls.length) refuse('rehearsals.copy.empty', 'There are no calls in this week to copy.', { status: 422, remedy: 'Choose a week that has calls.' })
  const units = await all<{ call_id: string, unit_id: string, at_local: string | null, cut: number }>(`SELECT cu.call_id, cu.unit_id, cu.at_local, u.state = 'cut' AS cut
    FROM rehearsals_call_units cu JOIN rehearsals_units u ON u.id = cu.unit_id WHERE cu.call_id IN (${inWeek}) ORDER BY cu.call_id, cu.sort`, schedule.id, start, end)
  const people = await all<{ call_id: string, account_id: string, from_at: number | null, until_at: number | null }>(
    `SELECT call_id, account_id, from_at, until_at FROM rehearsals_call_people WHERE call_id IN (${inWeek}) AND (source = 'added' OR from_at IS NOT NULL OR until_at IS NOT NULL) ORDER BY call_id, account_id`, schedule.id, start, end)
  const zone = await theatreTimeZone()
  // The same local time a week on, so a change of the clocks between the two weeks keeps the hour.
  const later = (at: number) => {
    const p = localParts(at, zone)
    return instantOfLocal(previousDate(localDateOf(at, zone), -WEEK), `${clock(p.hour)}:${clock(p.minute)}`, zone)
  }
  const team = new Set((await listTeam(productionId)).map(m => m.accountId))
  const ahead = calls.filter(c => later(c.starts_at) > nowMs())
  if (!ahead.length) refuse('rehearsals.copy.started', 'Every call in this week would already have started a week later.', { status: 422, remedy: 'Copy a later week.' })
  const copying = new Set(ahead.map(c => c.id))
  const skipped: CopySkipped = {
    started: calls.length - ahead.length,
    units: units.filter(u => copying.has(u.call_id) && u.cut).length,
    people: people.filter(p => copying.has(p.call_id) && !team.has(p.account_id)).length,
  }
  const callIds: string[] = []
  const warnings: CallWarning[] = []
  for (const c of ahead) {
    const made = await makeCall(unit, actor, {
      productionId, kindTermId: c.kind_term_id, title: c.title, startsAt: later(c.starts_at), endsAt: later(c.ends_at),
      bookableId: c.bookable_id, place: c.place, notes: c.notes, privateNotes: c.private_notes,
      units: units.filter(u => u.call_id === c.id && !u.cut).map(u => ({ unitId: u.unit_id, atLocal: u.at_local })),
      people: people.filter(p => p.call_id === c.id && team.has(p.account_id)).map(p => ({ accountId: p.account_id, fromAt: p.from_at === null ? null : later(p.from_at), untilAt: p.until_at === null ? null : later(p.until_at) })),
    })
    callIds.push(made.callId)
    warnings.push(...made.warnings)
  }
  unit.audit({ action: 'create', record: ['rehearsals.schedule', schedule.id], detail: { copiedWeek: from, copied: ahead.length, ...skipped } })
  return { copied: ahead.length, skipped, callIds, warnings }
}
