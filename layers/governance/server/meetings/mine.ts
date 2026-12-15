// Your meetings (GV-23.3, M4): every meeting a person was sent the agenda of or added to, through any
// account merged with theirs, coming ones first; with their own attendance and the calendar link.
import { all, first, nowMs } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { AttendanceStatus, MyMeeting } from '../../shared/governance'
import { calendarLink } from './calendar'
import { meetingWith, shape } from './rows'
import type { Raw } from './rows'
import { whereInWords } from './words'

const PAGE = 50 // not-policy: a page of a person's meetings

const ON_LIST = `EXISTS (SELECT 1 FROM governance_meeting_attendance a WHERE a.meeting_id = m.id AND a.account_id IN (${accountScopeSql('?1')}))`

export async function myMeetings(accountId: string): Promise<MyMeeting[]> {
  const rows = await all<Raw & { mine: AttendanceStatus }>(`${meetingWith(`, (SELECT a.status FROM governance_meeting_attendance a
      WHERE a.meeting_id = m.id AND a.account_id IN (${accountScopeSql('?1')}) LIMIT 1) AS mine`)}
    WHERE m.state != 'draft' AND ${ON_LIST}
    ORDER BY m.ends_at < ?2, CASE WHEN m.ends_at >= ?2 THEN m.starts_at END, m.starts_at DESC LIMIT ?3`, accountId, nowMs(), PAGE)
  return Promise.all(rows.map(async ({ mine, ...r }) => ({ ...shape(r), mine, where: await whereInWords(r), calendar: await calendarLink(r.id) })))
}

/** For counts on My account and the members' home: coming meetings that are going ahead. */
export async function countMyMeetings(accountId: string): Promise<number> {
  return (await first<{ n: number }>(`SELECT count(*) AS n FROM governance_meetings m WHERE m.state = 'agenda_sent' AND m.ends_at >= ?2 AND ${ON_LIST}`, accountId, nowMs()))?.n ?? 0
}
