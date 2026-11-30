// communications.settle-subscriptions (part 2, "When two accounts are merged", R-34): before the move,
// each list both accounts are on keeps the stricter state on the survivor's row and sets the other aside.
import { sql } from 'drizzle-orm'
import { all, nowMs, recordMergeItems, type MergeRef, type MergeUndoAnswer, type UnitView } from '#kit'
import type { ConsentAction, Side, SubscriptionState } from '../shared/codes'
import { consentRecords } from './db/schema'

const T = 'communications_subscriptions'
const unsubscribed = (a: string) => `${a}.state = 'unsubscribed'`
/** The other account's row carries the unsubscribe: it alone has one, or it has the earlier. */
const takeOther = `(${unsubscribed('m')} AND (NOT ${unsubscribed('s')} OR m.unsubscribed_at < s.unsubscribed_at))`
const stricter = `CASE WHEN ${unsubscribed('s')} OR ${unsubscribed('m')} THEN 'unsubscribed' WHEN s.state = 'subscribed' OR m.state = 'subscribed' THEN 'subscribed' ELSE 'pending' END`
const earlier = (column: string) => `CASE WHEN s.${column} IS NULL THEN m.${column} WHEN m.${column} IS NULL THEN s.${column} ELSE min(s.${column}, m.${column}) END`
const ACTION_OF: Record<SubscriptionState, ConsentAction> = { unsubscribed: 'withdrawn', subscribed: 'granted', pending: 'requested' }
const RANK: Record<SubscriptionState, number> = { unsubscribed: 3, subscribed: 2, pending: 1 } // not-policy: an order, not a quantity

interface Pair { list_id: string, side: Side, s: SubscriptionState, m: SubscriptionState }

/** The survivor's rows take the stricter state; then each list gets one merge record, and the other rows are set aside. */
export async function settleSubscriptions(unit: UnitView, ref: MergeRef): Promise<undefined> {
  const at = nowMs()
  const pairs = await all<Pair>(`SELECT s.list_id, s.side, s.state AS s, m.state AS m FROM ${T} s JOIN ${T} m ON m.list_id = s.list_id
    WHERE s.account_id = ?1 AND m.account_id = ?2`, ref.survivorId, ref.mergedAccountId) // exact-account: a merge sets the two accounts against each other
  if (!pairs.length) return undefined
  const pair = sql`m.list_id = s.list_id AND m.account_id = ${ref.mergedAccountId} AND s.account_id = ${ref.survivorId}` // exact-account: a merge sets the two accounts against each other
  unit.add(sql`UPDATE ${sql.raw(T)} AS s SET state = ${sql.raw(stricter)},
      unsubscribed_at = CASE WHEN ${sql.raw(takeOther)} THEN m.unsubscribed_at ELSE s.unsubscribed_at END,
      unsubscribe_reason = CASE WHEN ${sql.raw(takeOther)} THEN m.unsubscribe_reason ELSE s.unsubscribe_reason END,
      subscribed_at = ${sql.raw(earlier('subscribed_at'))},
      confirm_token_hash = CASE WHEN ${sql.raw(stricter)} = 'pending' THEN s.confirm_token_hash END,
      confirm_expires_at = CASE WHEN ${sql.raw(stricter)} = 'pending' THEN s.confirm_expires_at END,
      updated_at = ${at}
    FROM ${sql.raw(T)} AS m WHERE ${pair}`)
  unit.insertSet(consentRecords, pairs.map(p => ({
    listId: p.list_id, accountId: ref.survivorId, side: p.side, action: ACTION_OF[RANK[p.s] >= RANK[p.m] ? p.s : p.m],
    source: 'merge', originType: 'core.merge', originId: ref.mergeId, email: null, wordingId: null, actorId: null, statement: null,
  })))
  const hasCounterpart = sql`EXISTS (SELECT 1 FROM ${sql.raw(T)} s WHERE s.list_id = ${sql.raw(T)}.list_id AND s.account_id = ${ref.survivorId})` // exact-account: the survivor's own row
  recordMergeItems(unit, { mergeId: ref.mergeId, table: T, column: 'account_id', mergedAccountId: ref.mergedAccountId, action: 'set-aside', where: hasCounterpart })
  unit.add(sql`UPDATE ${sql.raw(T)} SET set_aside_account_id = account_id, set_aside_merge_id = ${ref.mergeId}, account_id = NULL, updated_at = ${at}
    WHERE account_id = ${ref.mergedAccountId} AND ${hasCounterpart}`) // exact-account: the merged-away account's rows
  return undefined
}

/**
 * The undo, after identity has moved the rest back: each set-aside row returns, unsubscribed where
 * the survivor's row is, and consent history is only added to. Answers how many unsubscribes stood.
 */
export async function returnSubscriptions(unit: UnitView, ref: MergeRef): Promise<MergeUndoAnswer> {
  const at = nowMs()
  const rows = await all<{ list_id: string, account: string, side: Side, state: SubscriptionState, survivor: SubscriptionState | null }>(`SELECT r.list_id, r.set_aside_account_id AS account, r.side, r.state,
      (SELECT s.state FROM ${T} s WHERE s.list_id = r.list_id AND s.account_id = ?2) AS survivor
    FROM ${T} r WHERE r.set_aside_merge_id = ?1`, ref.mergeId, ref.survivorId) // exact-account: the survivor's own row
  if (!rows.length) return { notRestored: 0 }
  const record = (r: typeof rows[number], action: ConsentAction) => ({ listId: r.list_id, accountId: r.account, side: r.side, action, source: 'merge-undo', originType: 'core.merge', originId: ref.mergeId, email: null, wordingId: null, actorId: null, statement: null })
  const stood = rows.filter(r => r.survivor === 'unsubscribed')
  unit.insertSet(consentRecords, [
    ...rows.map(r => record(r, ACTION_OF[r.state])),
    ...stood.filter(r => r.state !== 'unsubscribed').map(r => record(r, 'withdrawn')),
  ])
  unit.add({ sql: `UPDATE ${T} AS r SET account_id = r.set_aside_account_id, set_aside_account_id = NULL, set_aside_merge_id = NULL, updated_at = ?3,
      state = 'unsubscribed',
      unsubscribed_at = CASE WHEN r.state <> 'unsubscribed' THEN s.unsubscribed_at ELSE r.unsubscribed_at END,
      unsubscribe_reason = CASE WHEN r.state <> 'unsubscribed' THEN s.unsubscribe_reason ELSE r.unsubscribe_reason END,
      confirm_token_hash = NULL, confirm_expires_at = NULL
    FROM (SELECT list_id, unsubscribed_at, unsubscribe_reason FROM ${T} WHERE account_id = ?2 AND state = 'unsubscribed') AS s
    WHERE r.set_aside_merge_id = ?1 AND s.list_id = r.list_id`, params: [ref.mergeId, ref.survivorId, at] }) // exact-account: the survivor's own rows
  // Every other row returns as it was.
  unit.add({ sql: `UPDATE ${T} SET account_id = set_aside_account_id, set_aside_account_id = NULL, set_aside_merge_id = NULL, updated_at = ?2 WHERE set_aside_merge_id = ?1`, params: [ref.mergeId, at] })
  return { notRestored: stood.length, reason: 'communications.merge.unsubscribe-stood' }
}
