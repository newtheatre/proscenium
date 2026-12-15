// Giving and closing actions (GV-29.1 to 29.3, X1, X2). Exactly one owner, a post of the body or a
// person; done and dropped are final, claimed by a conditional write on the open state.
import { z } from 'zod'
import { first, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { notify } from '#modules/core'
import { ACTION_LIMITS } from '../../shared/governance'
import type { ActionRow } from '../../shared/governance'
import { optionalText } from '../patch'
import { ownersOf } from './rows'

const owner = { ownerPostId: z.string().min(1).nullable().optional(), ownerAccountId: z.string().min(1).nullable().optional() }
const fields = { words: z.string().trim().min(1).max(ACTION_LIMITS.words), dueOn: z.iso.date().nullable().optional(), ...owner }
export const actionInput = z.object({ bodyId: z.string().min(1), meetingId: z.string().min(1).optional(), itemId: z.string().min(1).optional(), ...fields })
export const actionPatch = z.object(fields).partial()
export const closeInput = z.object({ state: z.enum(['done', 'dropped']), note: optionalText(ACTION_LIMITS.note) })

type Owner = { ownerPostId?: string | null, ownerAccountId?: string | null }

/** X1: exactly one owner; a post of this body, or a person who exists. */
async function checkOwner(bodyId: string, input: Owner): Promise<void> {
  if (!input.ownerPostId === !input.ownerAccountId)
    refuse('governance.action.one-owner', 'An action has exactly one owner: a post or a person.', { status: 422, fields: { ownerPostId: 'Choose a post or a person.' } })
  if (input.ownerPostId && !await first('SELECT 1 FROM governance_posts WHERE id = ? AND body_id = ? AND archived_at IS NULL', input.ownerPostId, bodyId))
    refuse('governance.action.no-post', 'There is no such post in this body.', { status: 422, fields: { ownerPostId: 'Choose one of its posts.' } })
  if (input.ownerAccountId && !await first('SELECT 1 FROM core_accounts WHERE id = ? AND anonymised_at IS NULL', input.ownerAccountId))
    refuse('governance.action.no-account', 'There is no such person.', { status: 422, fields: { ownerAccountId: 'Choose a person.' } })
}

/** The meeting and item it came from must be of this body. */
async function checkSource(input: z.infer<typeof actionInput>): Promise<void> {
  if (input.itemId && !input.meetingId) refuse('governance.action.item-without-meeting', 'An agenda item belongs to a meeting.', { status: 422 })
  if (input.meetingId && !await first('SELECT 1 FROM governance_meetings WHERE id = ? AND body_id = ?', input.meetingId, input.bodyId))
    refuse('governance.action.no-meeting', 'There is no such meeting of this body.', { status: 422 })
  if (input.itemId && !await first('SELECT 1 FROM governance_meeting_items WHERE id = ? AND meeting_id = ?', input.itemId, input.meetingId))
    refuse('governance.action.no-item', 'There is no such item on that meeting\'s agenda.', { status: 422 })
}

async function tellAssigned(unit: UnitView, action: { id: string, bodyId: string, words: string, dueOn: string | null } & Owner, body: string): Promise<void> {
  unit.announce('governance.action.assigned', { actionId: action.id, bodyId: action.bodyId, dueOn: action.dueOn }, { record: ['governance.action', action.id] })
  const to = await ownersOf({ ownerPostId: action.ownerPostId ?? null, ownerAccountId: action.ownerAccountId ?? null })
  if (to.length)
    await notify(unit, 'governance.action-assigned', { to, variables: { words: action.words, body, due: action.dueOn ?? 'no date' }, dedupeKey: `action-assigned:${action.id}:${action.ownerPostId ?? action.ownerAccountId}`, subject: ['governance.action', action.id] })
}

export async function createAction(unit: UnitView, actor: Actor, input: z.infer<typeof actionInput>): Promise<string> {
  const body = await first<{ name: string }>('SELECT name FROM governance_bodies WHERE id = ? AND archived_at IS NULL', input.bodyId)
  if (!body) refuse('governance.action.no-body', 'There is no such body.', { status: 422, fields: { bodyId: 'Choose a body.' } })
  await checkOwner(input.bodyId, input)
  await checkSource(input)
  const id = newId('gvx')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_actions (id, body_id, meeting_id, item_id, words, owner_post_id, owner_account_id, due_on, state, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
    params: [id, input.bodyId, input.meetingId ?? null, input.itemId ?? null, input.words, input.ownerPostId ?? null, input.ownerAccountId ?? null, input.dueOn ?? null, actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'create', record: ['governance.action', id], detail: { bodyId: input.bodyId, meetingId: input.meetingId ?? null } })
  await tellAssigned(unit, { id, ...input, dueOn: input.dueOn ?? null }, body!.name)
  return id
}

const COLUMNS = { words: 'words', dueOn: 'due_on', ownerPostId: 'owner_post_id', ownerAccountId: 'owner_account_id' } as const
const CLOSED = { code: 'governance.action.closed', reason: 'This action is done or dropped, so it cannot change.', remedy: 'Add a new action instead.' }

/** A manager rewords, re-dates or gives an open action to someone else; a new owner is told. */
export async function changeAction(unit: UnitView, action: ActionRow, patch: z.infer<typeof actionPatch>): Promise<void> {
  const moving = patch.ownerPostId !== undefined || patch.ownerAccountId !== undefined
  if (moving) {
    Object.assign(patch, { ownerPostId: patch.ownerPostId ?? null, ownerAccountId: patch.ownerAccountId ?? null })
    await checkOwner(action.bodyId, patch)
  }
  const keys = (Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]).filter(k => patch[k] !== undefined)
  if (!keys.length) return
  // A new due date may be reminded of again.
  const remind = patch.dueOn !== undefined && patch.dueOn !== action.dueOn ? ', reminded_for = NULL, overdue_told_on = NULL' : ''
  unit.add({
    sql: `UPDATE governance_actions SET ${keys.map(k => `${COLUMNS[k]} = ?`).join(', ')}${remind}, updated_at = ? WHERE id = ? AND state = 'open'`,
    params: [...keys.map(k => patch[k] ?? null), nowMs(), action.id],
  }).expect(1, CLOSED)
  unit.audit({ action: 'update', record: ['governance.action', action.id], detail: { fields: keys } })
  if (moving) await tellAssigned(unit, { ...action, ...patch, dueOn: patch.dueOn === undefined ? action.dueOn : patch.dueOn ?? null }, action.bodyName)
}

/** X2: done or dropped, once; two people closing at once leave one result. */
export function closeAction(unit: UnitView, actor: Actor, action: ActionRow, input: z.infer<typeof closeInput>): void {
  const at = nowMs()
  unit.add({
    sql: 'UPDATE governance_actions SET state = ?, closed_by = ?, closed_at = ?, close_note = ?, updated_at = ? WHERE id = ? AND state = \'open\'',
    params: [input.state, actor.accountId ?? null, at, input.note ?? null, at, action.id],
  }).expect(1, { ...CLOSED, reason: 'This action was closed a moment ago.' })
  unit.audit({ action: 'state', record: ['governance.action', action.id], detail: { to: input.state } })
  unit.announce('governance.action.closed', { actionId: action.id, state: input.state }, { record: ['governance.action', action.id] })
}
