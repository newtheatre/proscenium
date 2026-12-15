// Merging two accounts (part 2, M1 and M2). Two live nominations in one contest: the more advanced
// is kept and the other withdrawn. Two votes in one election stay, flagged for the returning officer.
import { sql } from 'drizzle-orm'
import { all, first, nowMs, recordMergeItems, type MergeRef, type MergeUndoAnswer, type UnitView } from '#kit'
import { logEntry } from './log'

const LIVE = '\'draft\', \'awaiting-acceptance\', \'awaiting-support\', \'submitted\', \'valid\'' // not-policy: the states of a live nomination
// Valid wins, then submitted, then awaiting support or acceptance, then draft; as strong and older wins.
const RANK = (alias: string) => `CASE ${alias}.state WHEN 'valid' THEN 5 WHEN 'submitted' THEN 4 WHEN 'awaiting-support' THEN 3 WHEN 'awaiting-acceptance' THEN 2 ELSE 1 END` // not-policy: an order, not a quantity

function losers(ref: MergeRef) {
  const t = sql.raw('elections_nominations')
  const two = sql`${ref.survivorId}, ${ref.mergedAccountId}`
  const rank = (alias: string) => sql.raw(RANK(alias))
  return sql`${t}.state IN (${sql.raw(LIVE)}) AND ${t}.account_id IN (${two}) AND EXISTS ( -- exact-account: a merge sets the two accounts against each other
    SELECT 1 FROM elections_nominations w
     WHERE w.contest_id = ${t}.contest_id AND w.id <> ${t}.id AND w.state IN (${sql.raw(LIVE)}) AND w.account_id IN (${two}) AND w.account_id <> ${t}.account_id -- exact-account: the other of the two
       AND (${rank('w')} > ${rank('elections_nominations')} OR (${rank('w')} = ${rank('elections_nominations')}
         AND (w.created_at < ${t}.created_at OR (w.created_at = ${t}.created_at AND w.id < ${t}.id)))))`
}

async function nominationsElections(ref: MergeRef): Promise<{ electionId: string, n: number }[]> {
  return all<{ electionId: string, n: number }>(
    `SELECT c.election_id AS electionId, count(*) AS n FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id
      WHERE n.state IN (${LIVE}) AND n.account_id IN (?1, ?2) -- exact-account: the two accounts merging
        AND EXISTS (SELECT 1 FROM elections_nominations w WHERE w.contest_id = n.contest_id AND w.id <> n.id AND w.state IN (${LIVE})
          AND w.account_id IN (?1, ?2) AND w.account_id <> n.account_id -- exact-account: the other of the two
          AND (${RANK('w')} > ${RANK('n')} OR (${RANK('w')} = ${RANK('n')} AND (w.created_at < n.created_at OR (w.created_at = n.created_at AND w.id < n.id)))))
      GROUP BY c.election_id`,
    ref.survivorId, ref.mergedAccountId,
  )
}

/** M2: the weaker of two live nominations in one contest is withdrawn, and each election's log says so. */
async function mergeNominations(unit: UnitView, ref: MergeRef): Promise<void> {
  for (const { electionId, n } of await nominationsElections(ref)) logEntry(unit, electionId, 'accounts-merged', { figures: { nominationsWithdrawn: n }, role: 'system' })
  for (const account of [ref.mergedAccountId, ref.survivorId])
    recordMergeItems(unit, { mergeId: ref.mergeId, table: 'elections_nominations', column: 'account_id', mergedAccountId: account, action: 'set-aside', onClose: 'keep', where: losers(ref) })
  const at = nowMs()
  unit.add(sql`UPDATE elections_nominations SET state = 'withdrawn', withdrawn_at = ${at}, updated_at = ${at} WHERE ${losers(ref)}`)
}

/**
 * M1: both accounts voted in one election not yet final. Both ballots stay, since nothing ties a
 * ballot to a voter; the merged-away row is listed and the log counts the double vote.
 */
async function mergeRegister(unit: UnitView, ref: MergeRef): Promise<void> {
  const both = `account_id = ?2 AND voted = 1 AND EXISTS (SELECT 1 FROM elections_register s WHERE s.election_id = elections_register.election_id AND s.account_id = ?1 AND s.voted = 1) -- exact-account: the two accounts merging
    AND election_id IN (SELECT id FROM elections_elections WHERE state NOT IN ('final', 'cancelled'))
    AND rowid NOT IN (SELECT CAST(row_id AS INTEGER) FROM core_account_merge_items WHERE merge_id = ?3 AND table_name = 'elections_register')`
  const doubles = await all<{ electionId: string }>(`SELECT election_id AS electionId FROM elections_register WHERE ${both}`, ref.survivorId, ref.mergedAccountId, ref.mergeId)
  for (const { electionId } of doubles) logEntry(unit, electionId, 'accounts-merged', { figures: { doubleVotes: 1 }, role: 'system' })
  if (doubles.length) {
    recordMergeItems(unit, {
      mergeId: ref.mergeId, table: 'elections_register', column: 'account_id', mergedAccountId: ref.mergedAccountId, action: 'set-aside', onClose: 'keep',
      where: sql`voted = 1 AND election_id IN (SELECT value FROM json_each(${JSON.stringify(doubles.map(d => d.electionId))}))`,
    })
  }
}

export async function mergeElections(unit: UnitView, ref: MergeRef): Promise<void> {
  await mergeNominations(unit, ref)
  await mergeRegister(unit, ref)
}

/** Undo leaves a withdrawn nomination withdrawn: the nominee stands again if they wish. */
export async function undoMergeElections(_unit: UnitView, ref: MergeRef): Promise<MergeUndoAnswer> {
  const listed = await first<{ n: number }>('SELECT count(*) AS n FROM core_account_merge_items WHERE merge_id = ? AND table_name = \'elections_nominations\'', ref.mergeId)
  return listed?.n ? { notRestored: listed.n, reason: 'elections.nomination-withdrawn' } : { notRestored: 0 }
}
