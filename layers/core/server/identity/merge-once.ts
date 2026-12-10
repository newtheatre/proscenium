// The core's rows a person holds once (part 4, Merge, "Set aside, do not delete"). Where both
// accounts hold one, a rule picks the row that stands; the other is set aside, so an undo gives it back.
import type { UnitView } from '#kit'

interface OnceRule {
  /** The columns besides account_id that make a row one of a kind. */
  keys: string[]
  /** When the merged-away row (m) beats the survivor's (s); only for a table of one row per account. */
  mergedWins?: string
  /** The stricter choice, copied onto the survivor's row from a merged-away row that loses. */
  stricter?: { set: string, when: string }
}

const FURTHER = (r: string) => `CASE ${r}.status WHEN 'accepted' THEN 3 WHEN 'more-info' THEN 2 WHEN 'submitted' THEN 1 ELSE 0 END`

export const ONCE: Record<string, OnceRule> = {
  core_authenticators: { keys: [] },
  core_access_shares: { keys: ['purpose'] },
  core_access_profiles: { keys: [], mergedWins: `${FURTHER('m')} > ${FURTHER('s')}` },
  core_notification_preferences: { keys: ['topic_key', 'channel'], stricter: { set: 'enabled = 0', when: 's.enabled = 1 AND m.enabled = 0' } },
  // The survivor keeps its own pins and takes the other's it lacks; a pin both hold stays the survivor's.
  core_navigation_pins: { keys: ['entry_id'] },
}

const pairs = (keys: string[]) => ['1 = 1', ...keys.map(k => `s.${k} = m.${k}`)].join(' AND ')
const listed = (action: 'moved' | 'set-aside') =>
  `rowid IN (SELECT CAST(row_id AS INTEGER) FROM core_account_merge_items WHERE merge_id = ?1 AND table_name = ?4 AND action = '${action}')`

/**
 * Stage one for one such table: lists each row, copies a stricter choice, and moves the rows that
 * win to the survivor. A survivor's row that loses swaps places with the winner, through the merge id.
 */
export function settleOnce(unit: UnitView, input: { mergeId: string, table: string, survivorId: string, mergedAccountId: string }): void {
  const { mergeId, table, survivorId, mergedAccountId } = input
  const rule = ONCE[table]!
  const t = `"${table}"`
  const on = pairs(rule.keys)
  const ids = [mergeId, survivorId, mergedAccountId]
  const params = [...ids, table]
  const wins = rule.mergedWins ?? '0'
  const losers = rule.mergedWins
    ? ` UNION ALL SELECT ?1, ?4, 'account_id', s.rowid, 'set-aside' FROM ${t} s JOIN ${t} m ON m.account_id = ?3 AND ${on} WHERE s.account_id = ?2 AND ${wins}`
    : ''
  unit.add({
    sql: `INSERT OR IGNORE INTO core_account_merge_items (merge_id, table_name, column_name, row_id, action)
          SELECT ?1, ?4, 'account_id', m.rowid, CASE WHEN s.rowid IS NULL OR ${wins} THEN 'moved' ELSE 'set-aside' END
            FROM ${t} m LEFT JOIN ${t} s ON s.account_id = ?2 AND ${on} WHERE m.account_id = ?3${losers}`,
    params,
  })
  if (rule.stricter) {
    unit.add({ sql: `UPDATE ${t} AS s SET ${rule.stricter.set} WHERE s.account_id = ?2 AND EXISTS (SELECT 1 FROM ${t} m WHERE m.account_id = ?3 AND ${on} AND ${rule.stricter.when})`, params: ids })
  }
  if (rule.mergedWins) unit.add({ sql: `UPDATE ${t} SET account_id = ?1 WHERE account_id = ?2 AND ${listed('set-aside')}`, params })
  unit.add({ sql: `UPDATE ${t} SET account_id = ?2 WHERE account_id = ?3 AND ${listed('moved')}`, params })
  if (rule.mergedWins) unit.add({ sql: `UPDATE ${t} SET account_id = ?3 WHERE account_id = ?1`, params: ids })
}

/**
 * Undo, before the listed moves go back: a survivor's row that lost to a moved one leaves the
 * merged-away account, parked on the merge id. Only a one-per-account table swaps, so the pair is plain.
 */
export function unsettleOnceBefore(unit: UnitView, merge: { id: string, survivor_id: string, merged_account_id: string }): void {
  for (const [table, rule] of Object.entries(ONCE)) {
    if (!rule.mergedWins) continue
    unit.add({
      sql: `UPDATE "${table}" SET account_id = ?1 WHERE account_id = ?3 AND ${listed('set-aside')}
              AND EXISTS (SELECT 1 FROM core_account_merge_items WHERE merge_id = ?1 AND table_name = ?4 AND action = 'moved')`,
      params: [merge.id, merge.survivor_id, merge.merged_account_id, table],
    })
  }
}

/**
 * Undo, after the listed moves went back: the parked row returns to the survivor unless it has made
 * a new one since, which stands. A stricter choice the merge carried stays on both (part 4, Merge).
 */
export function unsettleOnceAfter(unit: UnitView, merge: { id: string, survivor_id: string, merged_account_id: string }): void {
  for (const [table, rule] of Object.entries(ONCE)) {
    if (rule.mergedWins) {
      unit.add({ sql: `UPDATE OR IGNORE "${table}" SET account_id = ? WHERE account_id = ?`, params: [merge.survivor_id, merge.id] })
      unit.add({ sql: `DELETE FROM "${table}" WHERE account_id = ?`, params: [merge.id] })
    }
  }
  unit.add({
    sql: `INSERT OR IGNORE INTO core_notification_preferences (account_id, topic_key, channel, side, enabled, digest)
          SELECT ?2, topic_key, channel, side, 0, digest FROM core_notification_preferences
           WHERE account_id = ?3 AND enabled = 0 AND ${listed('moved')}`,
    params: [merge.id, merge.survivor_id, merge.merged_account_id, 'core_notification_preferences'],
  })
}
