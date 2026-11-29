// X3: one reminder per due date, `actions.reminder` before it, and an overdue digest at most once a day
// per owner. Each is marked on the action by a conditional write, so a second run tells nobody twice.
import { all, dayInWords, nowMs, today, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { previousDate } from '#kit/clock'
import { notify } from '#modules/core'
import { ownersOf } from './rows'

const DAY = 86_400 // not-policy: seconds in a day
const PAGE = 100 // not-policy: a bound on one run; the next run carries on

export interface DueAction { id: string, bodyName: string, words: string, dueOn: string, ownerPostId: string | null, ownerAccountId: string | null }

const DUE = `SELECT x.id, b.name AS bodyName, x.words, x.due_on AS dueOn, x.owner_post_id AS ownerPostId, x.owner_account_id AS ownerAccountId
  FROM governance_actions x JOIN governance_bodies b ON b.id = x.body_id WHERE x.state = 'open' AND x.due_on IS NOT NULL`

export async function dueReminders(): Promise<DueAction[]> {
  const on = await today()
  const until = previousDate(on, -Math.round(await useSetting('governance.actions.reminder') as number / DAY))
  return all<DueAction>(`${DUE} AND x.due_on >= ?1 AND x.due_on <= ?2 AND x.reminded_for IS NOT x.due_on ORDER BY x.due_on, x.id LIMIT ?3`, on, until, PAGE)
}

export async function remind(unit: UnitView, action: DueAction): Promise<void> {
  unit.add({ sql: 'UPDATE governance_actions SET reminded_for = due_on, updated_at = ? WHERE id = ? AND state = \'open\' AND due_on = ? AND reminded_for IS NOT due_on', params: [nowMs(), action.id, action.dueOn] })
    .expect(1, { code: 'governance.action.reminded', reason: 'This action was reminded of a moment ago.' })
  unit.audit({ action: 'update', record: ['governance.action', action.id], detail: { remindedFor: action.dueOn } })
  const to = await ownersOf(action)
  if (to.length)
    await notify(unit, 'governance.action-reminder', { to, variables: { words: action.words, body: action.bodyName, due: dayInWords(action.dueOn) }, dedupeKey: `action-reminder:${action.id}:${action.dueOn}`, subject: ['governance.action', action.id] })
}

/** Overdue actions not yet in today's digest. */
export async function dueOverdue(): Promise<DueAction[]> {
  return all<DueAction>(`${DUE} AND x.due_on < ?1 AND x.overdue_told_on IS NOT ?1 ORDER BY x.due_on, x.id LIMIT ?2`, await today(), PAGE)
}

/** One digest per person for the day, of every overdue action they own today. */
export async function byOwner(actions: DueAction[]): Promise<[string, DueAction[]][]> {
  const people = new Map<string, DueAction[]>()
  for (const action of actions) for (const id of await ownersOf(action)) people.set(id, [...people.get(id) ?? [], action])
  return [...people]
}

export async function sendOverdue(unit: UnitView, accountId: string, actions: DueAction[]): Promise<void> {
  const lines = actions.map(a => `- ${a.words} (${a.bodyName}, due ${dayInWords(a.dueOn)})`).join('\n')
  await notify(unit, 'governance.actions-overdue', { to: accountId, variables: { actions: lines }, dedupeKey: `actions-overdue:${await today()}` })
  unit.audit(actions.map(a => ({ action: 'update', record: ['governance.action', a.id] as const, detail: { overdueDigest: true } })))
}

export async function markOverdueTold(unit: UnitView, action: DueAction): Promise<void> {
  const on = await today()
  unit.add({ sql: 'UPDATE governance_actions SET overdue_told_on = ?, updated_at = ? WHERE id = ? AND state = \'open\' AND overdue_told_on IS NOT ?', params: [on, nowMs(), action.id, on] })
    .expect(1, { code: 'governance.action.told', reason: 'This action was in today\'s digest already.' })
  unit.audit({ action: 'update', record: ['governance.action', action.id], detail: { overdueToldOn: on } })
}
