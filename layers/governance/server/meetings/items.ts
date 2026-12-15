// Agenda items (GV-23.2, M1): added, changed, reordered and removed until the meeting is held. Once
// the agenda is out, each change tells everyone sent it, naming the item unless it is reserved (M8).
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { notify } from '#modules/core'
import { MEETING_LIMITS } from '../../shared/governance'
import type { MeetingRow } from '../../shared/governance'
import { optionalText } from '../patch'
import { sentTo } from './write'

const presenter = { presenterPostId: z.string().min(1).nullable().optional(), presenterAccountId: z.string().min(1).nullable().optional() }
export const itemInput = z.object({
  title: z.string().trim().min(1).max(MEETING_LIMITS.title),
  notes: optionalText(MEETING_LIMITS.notes),
  reserved: z.boolean().default(false),
  ...presenter,
})
export const itemPatch = itemInput.partial()
export const orderInput = z.object({ ids: z.array(z.string().min(1)).min(1).max(MEETING_LIMITS.items) })

const NOT_HELD = 'EXISTS (SELECT 1 FROM governance_meetings WHERE id = ?1 AND state IN (\'draft\', \'agenda_sent\'))'
const CLOSED = { code: 'governance.meeting.closed', reason: 'This meeting has been held or cancelled, so its agenda can no longer be changed.' }
const GONE = { ...CLOSED, code: 'governance.meeting.item-gone', reason: 'This item has gone, or the meeting has been held.' }

async function checkPresenter(meeting: MeetingRow, input: z.infer<typeof itemPatch>): Promise<void> {
  if (input.presenterPostId && input.presenterAccountId)
    refuse('governance.meeting.one-presenter', 'An item has one presenter: a post or a person.', { status: 422, fields: { presenterPostId: 'Choose a post or a person.' } })
  if (input.presenterPostId && !await first('SELECT 1 FROM governance_posts WHERE id = ? AND body_id = ?', input.presenterPostId, meeting.bodyId))
    refuse('governance.meeting.no-post', 'There is no such post in this body.', { status: 422, fields: { presenterPostId: 'Choose one of its posts.' } })
}

async function tellChanged(unit: UnitView, meeting: MeetingRow, words: string): Promise<void> {
  if (meeting.state !== 'agenda_sent') return
  await notify(unit, 'governance.meeting-changed', { to: await sentTo(meeting.id), variables: { title: meeting.title, body: meeting.bodyName, changes: words }, dedupeKey: `meeting-changed:${newId('chg')}`, subject: ['governance.meeting', meeting.id] })
}

const named = (title: string, reserved: boolean) => (reserved ? 'a members-only item' : `"${title}"`)

export async function addItem(unit: UnitView, meeting: MeetingRow, input: z.infer<typeof itemInput>): Promise<string> {
  await checkPresenter(meeting, input)
  const id = newId('gva')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_meeting_items (id, meeting_id, position, title, presenter_post_id, presenter_account_id, notes, reserved, created_at, updated_at)
      SELECT ?2, ?1, coalesce((SELECT max(position) + 1 FROM governance_meeting_items WHERE meeting_id = ?1), 0), ?3, ?4, ?5, ?6, ?7, ?8, ?8
      WHERE ${NOT_HELD} AND (SELECT count(*) FROM governance_meeting_items WHERE meeting_id = ?1) < ?9`,
    params: [meeting.id, id, input.title, input.presenterPostId ?? null, input.presenterAccountId ?? null, input.notes ?? null, input.reserved ? 1 : 0, at, MEETING_LIMITS.items],
  }).expect(1, { ...CLOSED, reason: `${CLOSED.reason} An agenda also holds at most ${MEETING_LIMITS.items} items.` })
  unit.audit({ action: 'update', record: ['governance.meeting', meeting.id], detail: { item: id, added: true } })
  await tellChanged(unit, meeting, `${named(input.title, input.reserved)} has been added to the agenda.`)
  return id
}

const AFTER = 3 // not-policy: numbered parameters follow the meeting and the item
const COLUMNS = { title: 'title', notes: 'notes', reserved: 'reserved', presenterPostId: 'presenter_post_id', presenterAccountId: 'presenter_account_id' } as const

export async function changeItem(unit: UnitView, meeting: MeetingRow, itemId: string, patch: z.infer<typeof itemPatch>): Promise<void> {
  if (patch.presenterPostId) patch.presenterAccountId = null
  if (patch.presenterAccountId) patch.presenterPostId = null
  await checkPresenter(meeting, patch)
  const keys = (Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]).filter(k => patch[k] !== undefined)
  if (!keys.length) return
  const item = await first<{ title: string, reserved: number }>('SELECT title, reserved FROM governance_meeting_items WHERE id = ? AND meeting_id = ?', itemId, meeting.id)
  unit.add({
    sql: `UPDATE governance_meeting_items SET ${keys.map((k, i) => `${COLUMNS[k]} = ?${i + AFTER}`).join(', ')}, updated_at = ?${keys.length + AFTER} WHERE id = ?2 AND meeting_id = ?1 AND ${NOT_HELD}`,
    params: [meeting.id, itemId, ...keys.map(k => (typeof patch[k] === 'boolean' ? (patch[k] ? 1 : 0) : patch[k] ?? null)), nowMs()],
  }).expect(1, GONE)
  unit.audit({ action: 'update', record: ['governance.meeting', meeting.id], detail: { item: itemId, fields: keys } })
  if (item) await tellChanged(unit, meeting, `${named(patch.title ?? item.title, !!(patch.reserved ?? item.reserved))} on the agenda has changed.`)
}

export async function removeItem(unit: UnitView, meeting: MeetingRow, itemId: string): Promise<void> {
  const item = await first<{ title: string, reserved: number }>('SELECT title, reserved FROM governance_meeting_items WHERE id = ? AND meeting_id = ?', itemId, meeting.id)
  unit.add({ sql: `DELETE FROM governance_meeting_items WHERE id = ?2 AND meeting_id = ?1 AND ${NOT_HELD}`, params: [meeting.id, itemId] }).expect(1, GONE)
  unit.audit({ action: 'update', record: ['governance.meeting', meeting.id], detail: { item: itemId, removed: true } })
  if (item) await tellChanged(unit, meeting, `${named(item.title, !!item.reserved)} has been taken off the agenda.`)
}

/** The whole order at once, from the dragged list; it must name every item exactly once. */
export async function orderItems(unit: UnitView, meeting: MeetingRow, ids: string[]): Promise<void> {
  const have = (await all<{ id: string }>('SELECT id FROM governance_meeting_items WHERE meeting_id = ? ORDER BY id', meeting.id)).map(r => r.id)
  if (new Set(ids).size !== ids.length || ids.length !== have.length || [...ids].sort().some((id, i) => id !== have[i]))
    refuse('governance.meeting.order-stale', 'The agenda changed while you were reordering it.', { status: 409, remedy: 'Reload and drag again.' })
  unit.add({
    sql: `UPDATE governance_meeting_items SET position = (SELECT key FROM json_each(?2) WHERE value = governance_meeting_items.id), updated_at = ?3
      WHERE meeting_id = ?1 AND id IN (SELECT value FROM json_each(?2)) AND ${NOT_HELD}`,
    params: [meeting.id, JSON.stringify(ids), nowMs()],
  }).expect(ids.length, CLOSED)
  unit.audit({ action: 'update', record: ['governance.meeting', meeting.id], detail: { reordered: ids.length } })
}
