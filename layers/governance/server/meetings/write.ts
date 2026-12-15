// Making and changing a meeting (GV-23.1, M1, M7). A draft changes freely; once the agenda is out a
// change to the time or place tells everyone sent it; cancelling tells them too and frees their time.
import { z } from 'zod'
import { all, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { getSpace, notify } from '#modules/core'
import { MEETING_KINDS, MEETING_LIMITS, STANDARD_ITEMS } from '../../shared/governance'
import type { MeetingRow, StandardItem } from '../../shared/governance'
import { meetingItems as itemsTable } from '../db/schema'
import { optionalText } from '../patch'
import { whenInWords, whereInWords } from './words'

const link = z.union([z.literal(''), z.string().trim().url().startsWith('https://').max(MEETING_LIMITS.link)]).transform(v => v || null).nullable().optional()
const fields = {
  kind: z.enum(MEETING_KINDS),
  title: z.string().trim().min(1).max(MEETING_LIMITS.title),
  startsAt: z.number().int().positive(),
  endsAt: z.number().int().positive(),
  spaceId: z.string().min(1).nullable().optional(),
  place: optionalText(MEETING_LIMITS.place),
  onlineLink: link,
}
export const meetingInput = z.object({ bodyId: z.string().min(1), ...fields })
export const meetingPatch = z.object(fields).partial()
export const cancelInput = z.object({ reason: z.string().trim().min(1).max(MEETING_LIMITS.reason) })

/** GV-23.2: the three items every agenda starts with. */
export const STANDARD_TITLES: Record<StandardItem, string> = { apologies: 'Apologies', last_minutes: 'Minutes of the last meeting', matters_arising: 'Matters arising' }

async function checkPlace(times: { startsAt: number, endsAt: number }, spaceId: string | null | undefined): Promise<void> {
  if (times.endsAt <= times.startsAt) refuse('governance.meeting.ends-first', 'A meeting ends after it starts.', { status: 422, fields: { endsAt: 'After the start.' } })
  if (spaceId && !await getSpace(spaceId)) refuse('governance.meeting.no-space', 'There is no such space.', { status: 422, fields: { spaceId: 'Choose a space.' } })
}

export async function createMeeting(unit: UnitView, actor: Actor, input: z.infer<typeof meetingInput>): Promise<string> {
  await checkPlace(input, input.spaceId)
  if (!(await all('SELECT 1 FROM governance_bodies WHERE id = ? AND archived_at IS NULL', input.bodyId)).length)
    refuse('governance.meeting.no-body', 'There is no such body.', { status: 422, fields: { bodyId: 'Choose a body.' } })
  const id = newId('gvm')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_meetings (id, body_id, kind, title, starts_at, ends_at, space_id, place, online_link, state, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
    params: [id, input.bodyId, input.kind, input.title, input.startsAt, input.endsAt, input.spaceId ?? null, input.spaceId ? null : input.place ?? null, input.onlineLink ?? null, actor.accountId ?? null, at, at],
  })
  unit.insertSet(itemsTable, STANDARD_ITEMS.map((standard, position) => ({ id: newId('gva'), meetingId: id, position, standard, title: STANDARD_TITLES[standard] })))
  unit.audit({ action: 'create', record: ['governance.meeting', id], detail: { bodyId: input.bodyId, kind: input.kind } })
  return id
}

export async function sentTo(meetingId: string): Promise<string[]> {
  return (await all<{ id: string }>('SELECT account_id AS id FROM governance_meeting_attendance WHERE meeting_id = ? ORDER BY account_id', meetingId)).map(r => r.id)
}

const COLUMNS = { kind: 'kind', title: 'title', startsAt: 'starts_at', endsAt: 'ends_at', spaceId: 'space_id', place: 'place', onlineLink: 'online_link' } as const
const MOVES = ['startsAt', 'endsAt', 'spaceId', 'place', 'onlineLink'] as const
const OPEN = { code: 'governance.meeting.closed', reason: 'This meeting has been held or cancelled, so it can no longer be changed.' }

/** M1: what a change says to those sent the agenda; null when it moves nothing they need to know. */
async function changeWords(before: MeetingRow, after: MeetingRow): Promise<string | null> {
  const lines: string[] = []
  if (before.startsAt !== after.startsAt || before.endsAt !== after.endsAt) lines.push(`It now starts on ${await whenInWords(after.startsAt)}.`)
  if (before.spaceId !== after.spaceId || before.place !== after.place) lines.push(`It is now in ${await whereInWords(after) ?? 'a place to be confirmed'}.`)
  if (before.onlineLink !== after.onlineLink) lines.push(after.onlineLink ? 'The online link has changed.' : 'It is no longer online.')
  return lines.length ? lines.join(' ') : null
}

export async function changeMeeting(unit: UnitView, meeting: MeetingRow, patch: z.infer<typeof meetingPatch>): Promise<void> {
  if (patch.spaceId) patch.place = null
  if (patch.place) patch.spaceId = null
  const after = { ...meeting, ...patch } as MeetingRow
  await checkPlace(after, patch.spaceId)
  const keys = (Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]).filter(k => patch[k] !== undefined)
  if (!keys.length) return
  unit.add({
    sql: `UPDATE governance_meetings SET ${keys.map(k => `${COLUMNS[k]} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND state IN ('draft', 'agenda_sent')`,
    params: [...keys.map(k => patch[k] ?? null), nowMs(), meeting.id],
  }).expect(1, OPEN)
  unit.audit({ action: 'update', record: ['governance.meeting', meeting.id], detail: { fields: keys } })
  const changes = meeting.state === 'agenda_sent' && keys.some(k => (MOVES as readonly string[]).includes(k)) ? await changeWords(meeting, after) : null
  if (changes)
    await notify(unit, 'governance.meeting-changed', { to: await sentTo(meeting.id), variables: { title: after.title, body: meeting.bodyName, changes }, dedupeKey: `meeting-changed:${newId('chg')}`, subject: ['governance.meeting', meeting.id] })
}

/** M7: from draft or agenda sent, with a reason; everyone sent the agenda is told. */
export async function cancelMeeting(unit: UnitView, meeting: MeetingRow, input: z.infer<typeof cancelInput>): Promise<void> {
  unit.add({ sql: 'UPDATE governance_meetings SET state = \'cancelled\', cancel_reason = ?, updated_at = ? WHERE id = ? AND state IN (\'draft\', \'agenda_sent\')', params: [input.reason, nowMs(), meeting.id] })
    .expect(1, { code: 'governance.meeting.not-cancellable', reason: 'Only a meeting not yet held can be cancelled.' })
  unit.audit({ action: 'state', record: ['governance.meeting', meeting.id], detail: { to: 'cancelled' } })
  unit.announce('governance.meeting.cancelled', { meetingId: meeting.id, bodyId: meeting.bodyId }, { record: ['governance.meeting', meeting.id] })
  if (meeting.state !== 'agenda_sent') return
  await notify(unit, 'governance.meeting-cancelled', { to: await sentTo(meeting.id), variables: { title: meeting.title, body: meeting.bodyName, when: await whenInWords(meeting.startsAt), reason: input.reason }, dedupeKey: `meeting-cancelled:${meeting.id}`, subject: ['governance.meeting', meeting.id] })
}
