// Attendance (rules A3 to A5): switched on by rehearsals.attendance.enabled, taken from a call's start
// until seven days after its end, one statement for every mark; nothing else follows from a mark.
import { sql } from 'drizzle-orm'
import { all, first, nowMs, refuse, useSetting, type UnitView } from '#kit'
import type { AttendanceInput } from '../shared/attendance'
import type { CallState } from '../shared/states'

const AFTER = 7 * 86_400_000 // not-policy: rule A4's window, fixed by the spec

/** A3, A4: the marks given, set-wise; people left out keep theirs, and the first mark sets attendance_taken. */
export async function markAttendance(unit: UnitView, callId: string, input: AttendanceInput): Promise<{ marked: number }> {
  if (!await useSetting('rehearsals.attendance.enabled')) refuse('rehearsals.attendance.off', 'Attendance is not recorded for rehearsals here.', { status: 409, remedy: 'An admin can switch it on in the Rehearsals settings.' })
  const c = await first<{ state: CallState, starts_at: number, ends_at: number }>('SELECT state, starts_at, ends_at FROM rehearsals_calls WHERE id = ?', callId)
    ?? refuse('core.not-found', 'There is no such call.', { status: 404 })
  const at = nowMs()
  if (!(c.state === 'published' || c.state === 'done') || at < c.starts_at || at > c.ends_at + AFTER)
    refuse('rehearsals.attendance.window', 'Attendance can be taken from the start of a call until seven days after it ends.', { status: 409 })
  const called = new Set((await all<{ account_id: string }>('SELECT account_id FROM rehearsals_call_people WHERE call_id = ?', callId)).map(r => r.account_id))
  if (input.marks.some(m => !called.has(m.accountId))) refuse('rehearsals.attendance.not-called', 'Only the people called to this rehearsal can be marked.', { status: 422 })
  const marks = JSON.stringify(input.marks)
  const of = (field: string) => sql`(SELECT json_extract(j.value, ${`$.${field}`}) FROM json_each(${marks}) j WHERE json_extract(j.value, '$.accountId') = account_id)` // exact-account: ids read from these rows
  unit.add(sql`UPDATE rehearsals_call_people SET attendance = ${of('attendance')}, attendance_note = ${of('note')}, updated_at = ${at}
    WHERE call_id = ${callId} AND account_id IN (SELECT json_extract(value, '$.accountId') FROM json_each(${marks}))`) // exact-account: ids read from these rows
  unit.add(sql`UPDATE rehearsals_calls SET attendance_taken = 1, updated_at = ${at} WHERE id = ${callId} AND attendance_taken = 0`)
  unit.audit({ action: 'update', record: ['rehearsals.call', callId], detail: { attendance: input.marks.length } })
  return { marked: input.marks.length }
}
