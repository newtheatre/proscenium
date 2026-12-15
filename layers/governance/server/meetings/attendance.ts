// Apologies and attendance (GV-23.4, M3, M4). An expected person sends apologies until the start; from
// the start a manager records each person, and can correct it until the minutes are approved.
import { z } from 'zod'
import { first, localDate, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { ATTENDANCE } from '../../shared/governance'
import type { MeetingRow } from '../../shared/governance'
import { LAST_DAY } from '../terms'

export const apologiesInput = z.object({ apologies: z.boolean() })
export const attendanceInput = z.object({ accountId: z.string().min(1), status: z.enum(ATTENDANCE) })
export const attendeeInput = z.object({ accountId: z.string().min(1) })

/** M4: open to the expected person themselves while the agenda is out and the meeting has not started. */
export function sendApologies(unit: UnitView, actor: Actor, meeting: MeetingRow, apologies: boolean): void {
  if (!actor.accountId) refuse('core.access.denied', 'Only a person can send apologies.', { status: 403 })
  unit.add({
    sql: `UPDATE governance_meeting_attendance SET status = ?3, recorded_by = ?2, updated_at = ?4
      WHERE meeting_id = ?1 AND account_id IN (${accountScopeSql('?2')}) AND status IN ('expected', 'apologies')
        AND EXISTS (SELECT 1 FROM governance_meetings WHERE id = ?1 AND state = 'agenda_sent' AND starts_at > ?4)`,
    params: [meeting.id, actor.accountId, apologies ? 'apologies' : 'expected', nowMs()],
  }).expect(1, { code: 'governance.meeting.apologies-closed', reason: 'Apologies are for those sent the agenda, until the meeting starts.', remedy: 'Tell whoever runs the meeting instead.' })
  unit.audit({ action: 'update', record: ['governance.meeting', meeting.id], detail: { apologies } })
}

/** M4: from the start, until the minutes are approved; never for a cancelled meeting. */
export function recordAttendance(unit: UnitView, actor: Actor, meeting: MeetingRow, input: z.infer<typeof attendanceInput>): void {
  unit.add({
    sql: `UPDATE governance_meeting_attendance SET status = ?3, recorded_by = ?4, updated_at = ?5
      WHERE meeting_id = ?1 AND account_id IN (${accountScopeSql('?2')})
        AND EXISTS (SELECT 1 FROM governance_meetings WHERE id = ?1 AND state IN ('agenda_sent', 'held') AND starts_at <= ?5)`,
    params: [meeting.id, input.accountId, input.status, actor.accountId ?? null, nowMs()],
  }).expect(1, { code: 'governance.meeting.attendance-closed', reason: 'Attendance is recorded from the start of the meeting until its minutes are approved, for those on its list.' })
  unit.audit({ action: 'update', record: ['governance.meeting', meeting.id], detail: { attendance: input.accountId, status: input.status } })
}

/** M3: someone added after the agenda went out; expected when they hold a post of the body on the day. */
export async function addAttendee(unit: UnitView, actor: Actor, meeting: MeetingRow, accountId: string): Promise<void> {
  if (!await first('SELECT 1 FROM core_accounts WHERE id = ? AND anonymised_at IS NULL', accountId))
    refuse('governance.meeting.no-account', 'There is no such person.', { status: 422, fields: { accountId: 'Choose a person.' } })
  const holder = !!await first(`SELECT 1 FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id LEFT JOIN governance_term_ends e ON e.term_id = t.id
    WHERE p.body_id = ?1 AND t.account_id IN (${accountScopeSql('?2')}) AND t.starts_on <= ?3 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?3 LIMIT 1`,
  meeting.bodyId, accountId, await localDate(meeting.startsAt))
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_meeting_attendance (meeting_id, account_id, expected, status, recorded_by, created_at, updated_at)
      SELECT ?1, ?2, ?3, 'expected', ?4, ?5, ?5 WHERE EXISTS (SELECT 1 FROM governance_meetings WHERE id = ?1 AND state IN ('agenda_sent', 'held'))
        AND NOT EXISTS (SELECT 1 FROM governance_meeting_attendance WHERE meeting_id = ?1 AND account_id IN (${accountScopeSql('?2')}))`,
    params: [meeting.id, accountId, holder ? 1 : 0, actor.accountId ?? null, at],
  }).expect(1, { code: 'governance.meeting.attendee-taken', reason: 'This person is already on the list, or the meeting is not open for attendance.' })
  unit.audit({ action: 'update', record: ['governance.meeting', meeting.id], detail: { added: accountId, holder } })
}
