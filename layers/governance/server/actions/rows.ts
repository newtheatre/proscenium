// Reading actions (GV-29): open first, overdue first, then by due date. A post-owned action is whoever
// holds the post today (X1); a person who holds no post of the body any more needs a new owner (X4).
import { all, can, first, refuse, today } from '#kit'
import type { Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { accountLabel, canonicalAccount } from '#modules/core'
import type { ActionRow } from '../../shared/governance'
import { holdsOffice, officeHolders } from '../office'
import { LAST_DAY } from '../terms'

const PAGE = 200 // not-policy: a page of actions

const SURVIVOR = 'coalesce((SELECT coalesce(merged_into_id, id) FROM core_accounts WHERE id = x.owner_account_id), x.owner_account_id)'
/** X4: the owner still holds a post of the body today, through any account merged with theirs. */
const OWNER_IN_OFFICE = `EXISTS (SELECT 1 FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id LEFT JOIN governance_term_ends e ON e.term_id = t.id
  WHERE p.body_id = x.body_id AND t.account_id IN (SELECT ${SURVIVOR} UNION SELECT id FROM core_accounts WHERE merged_into_id = ${SURVIVOR})
    AND t.starts_on <= ?1 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?1)`

/** ?1 is always today. */
export const ACTION = `SELECT x.id, x.body_id AS bodyId, b.name AS bodyName, x.meeting_id AS meetingId, m.title AS meetingTitle, x.item_id AS itemId,
    x.words, x.owner_post_id AS ownerPostId, x.owner_account_id AS ownerAccountId, p.name AS postName, x.due_on AS dueOn, x.state,
    x.closed_at AS closedAt, x.close_note AS closeNote, (x.state = 'open' AND x.due_on < ?1) AS overdue,
    (x.state = 'open' AND x.owner_account_id IS NOT NULL AND NOT ${OWNER_IN_OFFICE}) AS needsNewOwner
  FROM governance_actions x JOIN governance_bodies b ON b.id = x.body_id LEFT JOIN governance_meetings m ON m.id = x.meeting_id
    LEFT JOIN governance_posts p ON p.id = x.owner_post_id`
const ORDER = 'ORDER BY x.state != \'open\', x.due_on IS NULL OR x.due_on >= ?1, x.due_on IS NULL, x.due_on, x.created_at, x.id'

type Raw = Omit<ActionRow, 'owner' | 'overdue' | 'needsNewOwner'> & { postName: string | null, overdue: number, needsNewOwner: number }

async function shape(rows: Raw[]): Promise<ActionRow[]> {
  return Promise.all(rows.map(async ({ postName, overdue, needsNewOwner, ...r }) => ({
    ...r,
    owner: postName ?? (r.ownerAccountId ? await accountLabel(r.ownerAccountId) : ''),
    overdue: !!overdue,
    needsNewOwner: !!needsNewOwner,
  })))
}

async function select(where: string, ...params: unknown[]): Promise<ActionRow[]> {
  return shape(await all<Raw>(`${ACTION} WHERE ${where} ${ORDER} LIMIT ${PAGE}`, await today(), ...params))
}

export async function requireAction(id: string): Promise<ActionRow> {
  const [row] = await select('x.id = ?2', id)
  return row ?? refuse('governance.action.not-found', 'There is no such action.', { status: 404 })
}

/** The bodies whose meetings the reader manages, for the actions list. */
export async function managedBodies(actor: Actor): Promise<{ id: string, name: string }[]> {
  const bodies = await all<{ id: string, name: string }>('SELECT id, name FROM governance_bodies WHERE archived_at IS NULL ORDER BY sort_order, name COLLATE NOCASE')
  const managed = await Promise.all(bodies.map(async b => (await can(actor, 'governance.meeting.manage', ['governance.body', b.id])).allowed))
  return bodies.filter((_, i) => managed[i])
}

export async function actionsOfBodies(bodyIds: string[]): Promise<ActionRow[]> {
  return select('x.body_id IN (SELECT value FROM json_each(?2))', JSON.stringify(bodyIds))
}

export const actionsOfMeeting = (meetingId: string) => select('x.meeting_id = ?2', meetingId)

/** GV-23.2: "Matters arising" lists the body's open actions live. */
export const openActionsOfBody = (bodyId: string) => select('x.body_id = ?2 AND x.state = \'open\'', bodyId)

/** How many open actions are past their date in the bodies the reader manages, for the console's home. */
export async function countOverdueManaged(actor: Actor): Promise<number> {
  const bodies = await managedBodies(actor)
  if (!bodies.length) return 0
  return (await first<{ n: number }>(`SELECT count(*) AS n FROM governance_actions x WHERE x.state = 'open' AND x.due_on < ?1
    AND x.body_id IN (SELECT value FROM json_each(?2))`, await today(), JSON.stringify(bodies.map(b => b.id))))?.n ?? 0
}

/** GV-29.4: a person's own open actions and those of the posts they hold today, overdue first. */
const MINE = `x.state = 'open' AND (x.owner_account_id IN (${accountScopeSql('?2')}) OR x.owner_post_id IN (SELECT t.post_id FROM governance_terms t
  LEFT JOIN governance_term_ends e ON e.term_id = t.id WHERE t.account_id IN (${accountScopeSql('?2')}) AND t.starts_on <= ?1 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?1))`
export async function openActions({ ownerAccountId }: { ownerAccountId: string }): Promise<ActionRow[]> {
  return select(MINE, ownerAccountId)
}

/** How many open actions are the person's, for counts on My account and the members' home. */
export async function countOpenActions(accountId: string): Promise<number> {
  return (await first<{ n: number }>(`SELECT count(*) AS n FROM governance_actions x WHERE ${MINE}`, await today(), accountId))?.n ?? 0
}

/** X1: who an action belongs to today: the person, or everyone holding the post. */
export async function ownersOf(action: Pick<ActionRow, 'ownerPostId' | 'ownerAccountId'>): Promise<string[]> {
  if (action.ownerAccountId) return [await canonicalAccount(action.ownerAccountId)]
  return action.ownerPostId ? officeHolders({ post: action.ownerPostId }) : []
}

/** GV-29.3: the owner (or a holder of the owning post) or a manager of the body. */
export async function mayClose(actor: Actor, action: ActionRow): Promise<boolean> {
  if ((await can(actor, 'governance.meeting.manage', ['governance.body', action.bodyId])).allowed) return true
  if ((await can(actor, 'governance.action.update', ['governance.action', action.id])).allowed) return true
  if (!actor.accountId || actor.kind !== 'person') return false
  if (action.ownerPostId) return holdsOffice(actor.accountId, { post: action.ownerPostId })
  return !!await first(`SELECT 1 WHERE ?1 IN (${accountScopeSql('?2')})`, action.ownerAccountId, actor.accountId)
}
