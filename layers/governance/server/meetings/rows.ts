// Reading meetings (GV-23): a draft is for the body's managers only; anyone with meeting.view on the
// body sees the rest. Reserved items are shown to the body's members and managers only (M8).
import { all, can, fact, first, nowMs, refuse } from '#kit'
import type { Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { accountLabel, placeName } from '#modules/core'
import { actionsOfMeeting, openActionsOfBody } from '../actions/rows'
import { lateness } from './notice'
import type { AttendanceRow, AttendanceStatus, MeetingDetail, MeetingItem, MeetingRow } from '../../shared/governance'

const PAGE = 200 // not-policy: a page of meetings

const COLUMNS = `SELECT m.id, m.body_id AS bodyId, b.name AS bodyName, m.kind, m.title, m.starts_at AS startsAt, m.ends_at AS endsAt,
    m.space_id AS spaceId, m.place, m.online_link AS onlineLink, m.state, m.late_notice_reason AS lateNoticeReason,
    m.agenda_sent_at AS agendaSentAt, m.quorum_met AS quorumMet, m.minutes_document_id AS minutesDocumentId, m.cancel_reason AS cancelReason,
    (SELECT count(*) FROM governance_meeting_attendance a WHERE a.meeting_id = m.id AND a.expected) AS expected,
    (SELECT count(*) FROM governance_meeting_attendance a WHERE a.meeting_id = m.id AND a.status = 'present') AS present`
const TABLES = 'FROM governance_meetings m JOIN governance_bodies b ON b.id = m.body_id'
export const MEETING = `${COLUMNS} ${TABLES}`
/** The meeting columns with more of the caller's, as `, expr AS name`. */
export const meetingWith = (extra: string) => `${COLUMNS}${extra} ${TABLES}`

export type Raw = Omit<MeetingRow, 'quorumMet' | 'started' | 'past'> & { quorumMet: number | null }
export function shape({ quorumMet, ...r }: Raw): MeetingRow {
  const now = nowMs()
  return { ...r, quorumMet: quorumMet === null ? null : !!quorumMet, started: r.startsAt <= now, past: r.endsAt < now }
}

export async function requireMeeting(id: string): Promise<MeetingRow> {
  const row = await first<Raw>(`${MEETING} WHERE m.id = ?`, id)
  return row ? shape(row) : refuse('governance.meeting.not-found', 'There is no such meeting.', { status: 404 })
}

export async function mayManage(actor: Actor, bodyId: string): Promise<boolean> {
  return (await can(actor, 'governance.meeting.manage', ['governance.body', bodyId])).allowed
}

/** A draft reads as not found to anyone who cannot manage the body's meetings. */
export async function requireVisible(actor: Actor, id: string): Promise<{ meeting: MeetingRow, manage: boolean }> {
  const meeting = await requireMeeting(id)
  const manage = await mayManage(actor, meeting.bodyId)
  if (meeting.state === 'draft' && !manage) refuse('governance.meeting.not-found', 'There is no such meeting.', { status: 404 })
  return { meeting, manage }
}

/** Upcoming first, soonest first; then past ones, latest first. */
export async function listMeetings(actor: Actor): Promise<{ meetings: MeetingRow[], bodies: { id: string, name: string, manage: boolean }[] }> {
  const bodies = await all<{ id: string, name: string }>('SELECT id, name FROM governance_bodies WHERE archived_at IS NULL ORDER BY sort_order, name COLLATE NOCASE')
  const reach = await Promise.all(bodies.map(async b => ({ ...b, view: (await can(actor, 'governance.meeting.view', ['governance.body', b.id])).allowed, manage: await mayManage(actor, b.id) })))
  const seen = reach.filter(b => b.view || b.manage)
  const rows = await all<Raw>(`${MEETING} WHERE m.body_id IN (SELECT value FROM json_each(?1)) AND (m.state != 'draft' OR m.body_id IN (SELECT value FROM json_each(?2)))
    ORDER BY m.ends_at < ?3, CASE WHEN m.ends_at >= ?3 THEN m.starts_at END, m.starts_at DESC LIMIT ?4`,
  JSON.stringify(seen.map(b => b.id)), JSON.stringify(seen.filter(b => b.manage).map(b => b.id)), nowMs(), PAGE)
  return { meetings: rows.map(shape), bodies: seen.map(({ id, name, manage }) => ({ id, name, manage })) }
}

async function presenter(r: { presenterPostId: string | null, presenterAccountId: string | null, postName: string | null }): Promise<string | null> {
  if (r.postName) return r.postName
  return r.presenterAccountId ? accountLabel(r.presenterAccountId) : null
}

export async function meetingItems(meetingId: string, reserved: boolean): Promise<MeetingItem[]> {
  const rows = await all<Omit<MeetingItem, 'presenter' | 'reserved'> & { reserved: number, postName: string | null }>(`SELECT i.id, i.position, i.standard, i.title,
      i.presenter_post_id AS presenterPostId, i.presenter_account_id AS presenterAccountId, p.name AS postName, i.notes, i.reserved
    FROM governance_meeting_items i LEFT JOIN governance_posts p ON p.id = i.presenter_post_id
    WHERE i.meeting_id = ?1 AND (?2 OR NOT i.reserved) ORDER BY i.position, i.id`, meetingId, reserved ? 1 : 0)
  return Promise.all(rows.map(async ({ postName, reserved, ...r }) => ({ ...r, reserved: !!reserved, presenter: await presenter({ ...r, postName }) })))
}

export async function attendance(meetingId: string): Promise<AttendanceRow[]> {
  const rows = await all<Omit<AttendanceRow, 'name' | 'expected'> & { expected: number }>(`SELECT account_id AS accountId, expected, status, updated_at AS updatedAt
    FROM governance_meeting_attendance WHERE meeting_id = ? ORDER BY expected DESC, account_id`, meetingId)
  const named = await Promise.all(rows.map(async r => ({ ...r, expected: !!r.expected, name: await accountLabel(r.accountId) })))
  return named.sort((a, b) => Number(b.expected) - Number(a.expected) || a.name.localeCompare(b.name))
}

/** The reader's own attendance row, through any account merged into theirs. */
export async function myStatus(actor: Actor, meetingId: string): Promise<AttendanceStatus | null> {
  if (actor.kind !== 'person' || !actor.accountId) return null
  const row = await first<{ status: AttendanceStatus }>(`SELECT status FROM governance_meeting_attendance WHERE meeting_id = ?1 AND account_id IN (${accountScopeSql('?2')})`, meetingId, actor.accountId)
  return row?.status ?? null
}

/** M8: reserved business for the body's members and managers. */
export async function seesReserved(actor: Actor, bodyId: string, manage: boolean): Promise<boolean> {
  return manage || fact('governance.member-of', actor, ['governance.body', bodyId])
}

export async function meetingDetail(actor: Actor, meeting: MeetingRow, manage: boolean): Promise<MeetingDetail> {
  const body = await first<{ quorum: number | null }>('SELECT quorum FROM governance_bodies WHERE id = ?', meeting.bodyId)
  const where = meeting.spaceId ? await placeName(meeting.spaceId) : meeting.place
  // Actions may come from reserved items, so they are for the body's members and managers too.
  const member = await seesReserved(actor, meeting.bodyId, manage)
  return {
    meeting: { ...meeting, where, quorum: body?.quorum ?? null },
    items: await meetingItems(meeting.id, member),
    attendance: manage ? await attendance(meeting.id) : [],
    actions: member ? await actionsOfMeeting(meeting.id) : [],
    arising: member ? await openActionsOfBody(meeting.bodyId) : [],
    access: { manage, member, mine: await myStatus(actor, meeting.id) },
    notice: manage && meeting.state === 'draft' ? await lateness(meeting) : null,
  }
}
