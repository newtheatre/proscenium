// A meeting in calendars: the feed (C-70), the one-meeting file the agenda links to, and busy time
// (C-66). Titles are the body and the kind only, never agenda words; drafts never appear.
import { all, first, linkTokens, siteUrl, today } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { siteMarker } from '#modules/core'
import { icsFile } from '#modules/calendar-feed'
import type { MeetingKind, MeetingState } from '../../shared/governance'
import { LAST_DAY } from '../terms'
import { whereInWords } from './words'

export const FEED = 'governance.meetings'
const KIND_WORDS: Record<MeetingKind, string> = { ordinary: 'ordinary meeting', annual: 'annual general meeting', extraordinary: 'extraordinary meeting' }

interface Row { id: string, bodyName: string, kind: MeetingKind, startsAt: number, endsAt: number, spaceId: string | null, place: string | null, state: MeetingState, updatedAt: number, status: string | null }

const SELECT = 'SELECT m.id, b.name AS bodyName, m.kind, m.starts_at AS startsAt, m.ends_at AS endsAt, m.space_id AS spaceId, m.place, m.state, m.updated_at AS updatedAt'

export const feedTitle = (r: Pick<Row, 'bodyName' | 'kind'>) => `${r.bodyName}: ${KIND_WORDS[r.kind]}`

/** The meetings in [from, to) a person was sent the agenda of, or whose body they sit on today, drafts aside. */
export async function feedRows(accountId: string, from: number, to: number): Promise<Row[]> {
  return all<Row>(`${SELECT}, (SELECT a.status FROM governance_meeting_attendance a WHERE a.meeting_id = m.id AND a.account_id IN (${accountScopeSql('?1')}) LIMIT 1) AS status
    FROM governance_meetings m JOIN governance_bodies b ON b.id = m.body_id
    WHERE m.state != 'draft' AND m.starts_at < ?2 AND m.ends_at > ?3 AND (
      EXISTS (SELECT 1 FROM governance_meeting_attendance a WHERE a.meeting_id = m.id AND a.account_id IN (${accountScopeSql('?1')}))
      OR m.body_id IN (SELECT p.body_id FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id LEFT JOIN governance_term_ends e ON e.term_id = t.id
        WHERE t.account_id IN (${accountScopeSql('?1')}) AND t.starts_on <= ?4 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?4))
    ORDER BY m.starts_at, m.id`, accountId, to, from, await today())
}

export const calendarKey = (meetingId: string) => linkTokens.hash(`governance.meeting.calendar:${meetingId}`)

/** The link in the agenda email: the one meeting as a calendar file, with no sign-in. */
export async function calendarLink(meetingId: string): Promise<string> {
  return siteUrl(`/api/governance/meetings/${encodeURIComponent(meetingId)}/calendar.ics?k=${encodeURIComponent(await calendarKey(meetingId))}`)
}

/** The same UID as the feed gives it, so adding both makes one event. */
export async function meetingFile(meetingId: string): Promise<string | null> {
  const row = await first<Row>(`${SELECT}, NULL AS status FROM governance_meetings m JOIN governance_bodies b ON b.id = m.body_id WHERE m.id = ? AND m.state != 'draft'`, meetingId)
  if (!row) return null
  return icsFile(feedTitle(row), [{
    uid: `${FEED}.${row.id}@${await siteMarker()}`,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    title: feedTitle(row),
    location: await whereInWords(row) ?? undefined,
    status: row.state === 'cancelled' ? 'cancelled' : 'confirmed',
    updatedAt: row.updatedAt,
  }])
}

/** C-66: the expected, not sending apologies, at meetings whose agenda is out. */
export async function meetingBusy(accountIds: string[], from: number, to: number): Promise<{ accountId: string, meetingId: string, from: number, to: number }[]> {
  return all(`SELECT q.value AS accountId, m.id AS meetingId, m.starts_at AS "from", m.ends_at AS "to"
    FROM json_each(?1) q JOIN governance_meeting_attendance a ON a.account_id = q.value JOIN governance_meetings m ON m.id = a.meeting_id
    WHERE m.state IN ('agenda_sent', 'held') AND a.status != 'apologies' AND m.starts_at < ?2 AND m.ends_at > ?3
    ORDER BY q.value, m.starts_at`, JSON.stringify(accountIds), to, from)
}
