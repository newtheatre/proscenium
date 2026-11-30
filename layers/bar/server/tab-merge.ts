// Staff tabs when two accounts merge (part 5, core.merge-handler). If both hold a live staff tab, the
// merged-away one is joined to the survivor's before the holder column moves; no sale changes its tab.
import { NOT_YET, first, nowMs, type MergeAnswer, type MergeRef, type MergeUndoAnswer, type UnitView } from '#kit'

interface Live { id: string, state: 'open' | 'settling' }

const liveTab = (accountId: string) =>
  first<Live>("SELECT id, state FROM bar_tabs WHERE kind = 'staff' AND holder_account = ? AND state IN ('open', 'settling')", accountId) // exact-account: the unique rule and the move are on stored ids

const CHANGED = { code: 'bar.tab.merge-changed', reason: 'A staff tab changed while the accounts were merging.', remedy: 'The merge tries again by itself.' }

/** Joins the merged-away account's live staff tab to the survivor's; waits while either is being paid. */
export async function joinStaffTabs(unit: UnitView, ref: MergeRef): Promise<MergeAnswer> {
  const [absorbed, kept] = [await liveTab(ref.mergedAccountId), await liveTab(ref.survivorId)]
  if (!absorbed || !kept) return undefined
  if (absorbed.state === 'settling' || kept.state === 'settling') return NOT_YET
  const at = nowMs()
  // Tabs an earlier merge joined to the absorbed one follow it to the survivor's.
  unit.add({ sql: "UPDATE bar_tabs SET joined_to = ?, updated_at = ? WHERE joined_to = ? AND state = 'joined'", params: [kept.id, at, absorbed.id] })
  unit.add({
    sql: `UPDATE bar_tabs SET state = 'joined', joined_to = ?1, joined_by_merge = ?2, updated_at = ?3
          WHERE id = ?4 AND state = 'open' AND EXISTS (SELECT 1 FROM bar_tabs WHERE id = ?1 AND state = 'open')`, // not-policy: numbered parameters
    params: [kept.id, ref.mergeId, at, absorbed.id],
  }).expect(1, CHANGED)
  unit.audit({ action: 'state', record: ['bar.tab', absorbed.id], detail: { to: 'joined', joinedTo: kept.id, mergeId: ref.mergeId } })
  return undefined
}

interface Joined { id: string, keptId: string, openedBy: string, holder: string | null, keptState: string, closedBy: string | null, closedAt: number | null, reason: string | null }

/**
 * Undo, after the holder column has moved back: the tab this merge joined follows the survivor's tab.
 * Open, it reopens; settled or written off, it closes the same way; being paid, it waits.
 */
export async function unjoinStaffTabs(unit: UnitView, ref: MergeRef): Promise<MergeUndoAnswer | typeof NOT_YET> {
  const tab = await first<Joined>(
    `SELECT t.id, t.joined_to AS keptId, t.opened_by AS openedBy, t.holder_account AS holder, k.state AS keptState,
            k.closed_by AS closedBy, k.closed_at AS closedAt, k.write_off_reason_term AS reason
       FROM bar_tabs t JOIN bar_tabs k ON k.id = t.joined_to WHERE t.joined_by_merge = ? AND t.state = 'joined'`,
    ref.mergeId,
  )
  if (!tab) return { notRestored: 0 }
  if (tab.keptState === 'settling') return NOT_YET
  // A tab written off by the person who opened or holds this one cannot be written off by them again.
  if (tab.keptState === 'written_off' && (tab.closedBy === tab.openedBy || tab.closedBy === tab.holder)) return { notRestored: 1, reason: 'bar.tab-closed-by-holder' }
  const at = nowMs()
  unit.add({
    sql: `UPDATE bar_tabs SET state = ?1, joined_to = NULL, joined_by_merge = NULL, updated_at = ?2,
                 closed_by = CASE WHEN ?1 = 'open' THEN NULL ELSE ?3 END, closed_at = CASE WHEN ?1 = 'open' THEN NULL ELSE ?4 END,
                 write_off_reason_term = CASE WHEN ?1 = 'written_off' THEN ?5 END,
                 intent_id = CASE WHEN ?1 = 'settled' THEN (SELECT intent_id FROM bar_tabs WHERE id = ?6) END,
                 part_id = CASE WHEN ?1 = 'settled' THEN (SELECT part_id FROM bar_tabs WHERE id = ?6) END
          WHERE id = ?7 AND state = 'joined' AND joined_by_merge = ?8`, // not-policy: numbered parameters
    params: [tab.keptState, at, tab.closedBy, tab.closedAt, tab.reason, tab.keptId, tab.id, ref.mergeId],
  }).expect(1, CHANGED)
  // Tabs that followed it to the survivor's go back to it.
  unit.add({
    sql: "UPDATE bar_tabs SET joined_to = ?, updated_at = ? WHERE joined_to = ? AND state = 'joined' AND holder_account = ? AND joined_by_merge <> ?", // exact-account: the column has just moved back
    params: [tab.id, at, tab.keptId, ref.mergedAccountId, ref.mergeId],
  })
  unit.audit({ action: 'state', record: ['bar.tab', tab.id], detail: { to: tab.keptState, from: 'joined', joinedTo: tab.keptId, mergeId: ref.mergeId } })
  return { notRestored: 0 }
}
