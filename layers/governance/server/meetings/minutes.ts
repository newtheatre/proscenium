// Held and minuted (GV-23.5 to 23.7, M5, M6): marking held sets the quorum line and opens the minutes, a
// register document on the meeting; its approval by sign-off moves the meeting on in the same batch.
import { dayInWords, first, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { DOCUMENT_LIMITS } from '../../shared/governance'
import type { AttendanceStatus, MeetingRow } from '../../shared/governance'
import { createDocument } from '../register/documents'
import type { DocumentRow } from '../register/documents'
import { actionsOfMeeting } from '../actions/rows'
import { attendance, meetingItems } from './rows'
import { whenInWords, whereInWords } from './words'

export const MINUTES = 'governance.minutes'

async function minutesOwner(actor: Actor, bodyId: string): Promise<{ ownerPostId?: string, ownerAccountId?: string }> {
  const post = await first<{ id: string }>(`SELECT p.id FROM governance_bodies b JOIN governance_posts p ON p.id = b.minutes_post_id AND p.archived_at IS NULL
    WHERE b.id = ?`, bodyId)
  if (post) return { ownerPostId: post.id }
  if (!actor.accountId) refuse('governance.meeting.no-minutes-owner', 'Set the post that writes this body\'s minutes first.', { status: 409 })
  return { ownerAccountId: actor.accountId }
}

/** M5: present holders against the body's quorum; null when the body has none. */
async function quorumOf(meeting: MeetingRow): Promise<boolean | null> {
  const row = await first<{ quorum: number | null, present: number }>(`SELECT b.quorum,
      (SELECT count(*) FROM governance_meeting_attendance a WHERE a.meeting_id = ?1 AND a.expected AND a.status = 'present') AS present
    FROM governance_bodies b WHERE b.id = ?2`, meeting.id, meeting.bodyId)
  return row?.quorum ? row.present >= row.quorum : null
}

export async function markHeld(unit: UnitView, actor: Actor, meeting: MeetingRow): Promise<{ minutesDocumentId: string }> {
  if (meeting.state !== 'agenda_sent') refuse('governance.meeting.not-sent', 'Only a meeting whose agenda went out can be marked held.', { status: 409 })
  if (nowMs() < meeting.startsAt) refuse('governance.meeting.not-started', 'This meeting has not started yet.', { status: 409, remedy: 'Mark it held once it has begun.' })
  const documentId = await createDocument(unit, actor, {
    kind: MINUTES,
    recordType: 'governance.meeting',
    recordId: meeting.id,
    title: `Minutes: ${meeting.title}`.slice(0, DOCUMENT_LIMITS.title),
    ...await minutesOwner(actor, meeting.bodyId),
  })
  const at = nowMs()
  unit.add({
    sql: `UPDATE governance_meetings SET state = 'held', minutes_document_id = ?2, updated_at = ?3, quorum_met = (SELECT CASE WHEN b.quorum IS NULL THEN NULL
        ELSE (SELECT count(*) FROM governance_meeting_attendance a WHERE a.meeting_id = ?1 AND a.expected AND a.status = 'present') >= b.quorum END
        FROM governance_bodies b WHERE b.id = governance_meetings.body_id)
      WHERE id = ?1 AND state = 'agenda_sent' AND starts_at <= ?3`,
    params: [meeting.id, documentId, at],
  }).expect(1, { code: 'governance.meeting.not-sent', reason: 'This meeting was marked held or cancelled a moment ago.' })
  unit.audit({ action: 'state', record: ['governance.meeting', meeting.id], detail: { to: 'held' } })
  unit.announce('governance.meeting.held', { meetingId: meeting.id, bodyId: meeting.bodyId, quorumMet: await quorumOf(meeting) }, { record: ['governance.meeting', meeting.id] })
  return { minutesDocumentId: documentId }
}

/** M6, GV-23.7: approving the latest minutes moves a held meeting to minutes approved; a later correction leaves it there. */
export function minutesSignedOff(unit: UnitView, doc: DocumentRow, kind: string): void {
  if (doc.kind !== MINUTES || doc.recordType !== 'governance.meeting' || !doc.recordId || kind !== 'approved') return
  unit.add({ sql: 'UPDATE governance_meetings SET state = \'minutes_approved\', updated_at = ? WHERE id = ? AND state = \'held\'', params: [nowMs(), doc.recordId] })
  unit.audit({ action: 'state', record: ['governance.meeting', doc.recordId], detail: { to: 'minutes_approved' } })
  unit.announce('governance.minutes.approved', { meetingId: doc.recordId, documentId: doc.id }, { record: ['governance.meeting', doc.recordId] })
}

const STATUS_WORDS: Record<AttendanceStatus, string> = { present: 'Present', apologies: 'Apologies', absent: 'Absent', expected: 'Not recorded' }

/** GV-23.6: a draft to write the minutes from: who came, the quorum line, the agenda and its actions. */
export async function minutesDraft(meeting: MeetingRow & { quorum: number | null }): Promise<string> {
  const people = await attendance(meeting.id)
  const groups = (Object.keys(STATUS_WORDS) as AttendanceStatus[]).map(s => ({ s, names: people.filter(p => p.status === s).map(p => p.name) })).filter(g => g.names.length)
  const present = people.filter(p => p.expected && p.status === 'present').length
  const quorum = meeting.quorum ? [`${present >= meeting.quorum ? 'Quorate' : 'Inquorate'}: ${present} of ${meeting.quorum} needed.`, ''] : []
  const items = await meetingItems(meeting.id, true)
  const actions = (await actionsOfMeeting(meeting.id)).map(a => `- ${a.words} (${a.owner}${a.dueOn ? `, by ${dayInWords(a.dueOn)}` : ''})`)
  return [
    `# Minutes: ${meeting.title}`,
    '',
    `${meeting.bodyName}, ${await whenInWords(meeting.startsAt)}${await whereInWords(meeting) ? `, ${await whereInWords(meeting)}` : ''}.`,
    '',
    ...groups.flatMap(g => [`**${STATUS_WORDS[g.s]}:** ${g.names.join(', ')}`, '']),
    '**Guests:** ',
    '',
    ...quorum,
    ...items.flatMap((item, i) => [`## ${i + 1}. ${item.title}${item.reserved ? ' (members only)' : ''}`, '', item.notes ?? '', '']),
    ...actions.length ? ['## Actions', '', ...actions, ''] : [],
  ].join('\n')
}
