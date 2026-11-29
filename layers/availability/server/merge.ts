// The merge handler, availability.settle-merge (part 2, "Merge"): where both accounts hold a row a
// person holds once, the further-along row is kept and the other set aside, so undo needs nothing.
import { notSetAside, recordMergeItems, type MergeRef, type UnitView } from '#kit'
import { sql, type SQL } from 'drizzle-orm'

/** A table a person is on once per parent, and what makes one row further along than another. */
interface Once { table: string, parent: string, rank: ((alias: string) => string)[] }

const ONCE: Once[] = [
  // Answered, then asked, then lapsed, then withdrawn; between two answers the later.
  { table: 'availability_request_people', parent: 'request_id', rank: [a => `CASE ${a}.state WHEN 'answered' THEN 4 WHEN 'asked' THEN 3 WHEN 'lapsed' THEN 2 ELSE 1 END`, a => `coalesce(${a}.answered_at, 0)`] }, // not-policy: an order, not a quantity
  { table: 'availability_find_people', parent: 'find_id', rank: [a => `${a}.must_have`] },
  { table: 'availability_find_votes', parent: 'slot_id', rank: [a => `${a}.updated_at`] },
  { table: 'availability_meeting_invitees', parent: 'meeting_id', rank: [a => `coalesce(${a}.responded_at, 0)`] },
]

/** `w` beats `t` on the ranks in turn, the older row winning a tie. */
function beats(ranks: Once['rank'], t: string): string {
  const [first, ...rest] = ranks
  if (!first) return `w.rowid < ${t}.rowid`
  return `(${first('w')} > ${first(t)} OR (${first('w')} = ${first(t)} AND ${beats(rest, t)}))`
}

/** The rows of `once` that give way: the other account holds a row of the same parent that beats it. */
function losers(once: Once, ref: MergeRef): SQL {
  const t = once.table
  const two = sql`${ref.survivorId}, ${ref.mergedAccountId}`
  return sql`${sql.raw(t)}.account_id IN (${two}) AND ${notSetAside(t, `${t}.rowid`)} AND EXISTS ( -- exact-account: a merge sets the two accounts against each other
    SELECT 1 FROM ${sql.raw(t)} w WHERE ${sql.raw(`w.${once.parent} = ${t}.${once.parent}`)} AND w.account_id IN (${two}) AND w.account_id <> ${sql.raw(t)}.account_id -- exact-account: the other of the two
      AND ${notSetAside(t, 'w.rowid')} AND ${sql.raw(beats(once.rank, t))})`
}

/** Sets aside each losing row; safe to run twice, since a row set aside no longer beats anything. */
export function settleMerge(unit: UnitView, ref: MergeRef): undefined {
  for (const once of ONCE) {
    for (const account of [ref.mergedAccountId, ref.survivorId])
      recordMergeItems(unit, { mergeId: ref.mergeId, table: once.table, column: 'account_id', mergedAccountId: account, action: 'set-aside', where: losers(once, ref) })
  }
  return undefined
}
