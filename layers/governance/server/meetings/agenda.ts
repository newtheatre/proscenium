// Sending the agenda (GV-23.3, M2, M3): never refused, but late it takes a reason shown on it. Who is
// expected is fixed now, the body's holders today by subquery; as members they see reserved items (M8).
import { z } from 'zod'
import { nowMs, refuse, today, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { notify } from '#modules/core'
import { MEETING_LIMITS } from '../../shared/governance'
import type { MeetingRow } from '../../shared/governance'
import { officeHolders } from '../office'
import { optionalText } from '../patch'
import { LAST_DAY } from '../terms'
import { calendarLink } from './calendar'
import { meetingItems } from './rows'
import { whenInWords, whereInWords } from './words'

const SECOND = 1000 // not-policy: settings are whole seconds
const DAY = 86_400 // not-policy: seconds in a day

export const agendaInput = z.object({ lateReason: optionalText(MEETING_LIMITS.reason) })

/** M2: whether sending now is inside the notice period, and how long that period is in days. */
export async function lateness(meeting: Pick<MeetingRow, 'startsAt'>): Promise<{ late: boolean, days: number }> {
  const notice = await useSetting('governance.meetings.agenda-notice') as number
  return { late: meeting.startsAt - nowMs() < notice * SECOND, days: Math.round(notice / DAY) }
}

export async function sendAgenda(unit: UnitView, meeting: MeetingRow, input: z.infer<typeof agendaInput>): Promise<void> {
  if (meeting.state !== 'draft') refuse('governance.meeting.agenda-already-sent', 'The agenda has already been sent.', { status: 409 })
  const { late, days } = await lateness(meeting)
  if (late && !input.lateReason)
    refuse('governance.meeting.late-reason', `The agenda is going out less than ${days} days before the meeting, so say why.`, { status: 422, fields: { lateReason: 'Say why it is late.' } })
  const at = nowMs()
  unit.add({
    sql: 'UPDATE governance_meetings SET state = \'agenda_sent\', agenda_sent_at = ?, late_notice_reason = ?, updated_at = ? WHERE id = ? AND state = \'draft\'',
    params: [at, late ? input.lateReason : null, at, meeting.id],
  }).expect(1, { code: 'governance.meeting.agenda-already-sent', reason: 'The agenda was sent a moment ago.' })
  unit.add({
    sql: `INSERT INTO governance_meeting_attendance (meeting_id, account_id, expected, status, created_at, updated_at)
      SELECT DISTINCT ?1, t.account_id, 1, 'expected', ?2, ?2 FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id
        LEFT JOIN governance_term_ends e ON e.term_id = t.id
      WHERE p.body_id = ?3 AND t.starts_on <= ?4 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?4
      ON CONFLICT (meeting_id, account_id) DO NOTHING`,
    params: [meeting.id, at, meeting.bodyId, await today()],
  })
  unit.audit({ action: 'state', record: ['governance.meeting', meeting.id], detail: { to: 'agenda_sent', late } })
  unit.announce('governance.meeting.agenda-sent', { meetingId: meeting.id, bodyId: meeting.bodyId, startsAt: meeting.startsAt }, { record: ['governance.meeting', meeting.id] })
  const holders = await officeHolders({ body: meeting.bodyId })
  if (!holders.length) return
  const lines = (await meetingItems(meeting.id, true)).map((item, i) => `${i + 1}. ${item.title}${item.presenter ? ` (${item.presenter})` : ''}`)
  const agenda = [...late ? [`This agenda is going out late: ${input.lateReason}`, ''] : [], ...lines].join('\n')
  await notify(unit, 'governance.agenda-sent', {
    to: holders,
    variables: { title: meeting.title, body: meeting.bodyName, agenda, when: await whenInWords(meeting.startsAt), where: await whereInWords(meeting) ?? 'to be confirmed', calendar: await calendarLink(meeting.id) },
    dedupeKey: `agenda-sent:${meeting.id}`,
    subject: ['governance.meeting', meeting.id],
  })
}
