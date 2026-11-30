// The prune (EL-32; part 6's retention settings): after an election is final, its ballots are deleted,
// who voted is unlinked from the person, and unsuccessful manifestos and photos are cleared, each after its own period.
import { all, nowMs, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { logEntry } from './log'
import { PHOTO_OWNER, PHOTO_SLOT } from './photos'

const SECOND = 1000 // not-policy: milliseconds in a second
const PAGE = 50 // not-policy: a bound on one run; the next run carries on
const FINAL_AT = '(SELECT max(r.final_at) FROM elections_results r JOIN elections_contests c ON c.id = r.contest_id WHERE c.election_id = e.id)'
const LINKED = 'SELECT 1 FROM elections_register g JOIN core_accounts a ON a.id = g.account_id WHERE g.election_id = e.id'
const PHOTO = `SELECT 1 FROM core_files f WHERE f.owner_type = '${PHOTO_OWNER}' AND f.slot = '${PHOTO_SLOT}' AND f.state IN ('pending', 'ready')`
const UNSUCCESSFUL = `SELECT n.id FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id
  WHERE c.election_id = ?1 AND (n.manifesto IS NOT NULL OR EXISTS (${PHOTO} AND f.owner_id = n.id))
    AND NOT EXISTS (SELECT 1 FROM elections_results r, json_each(r.elected) j WHERE r.contest_id = c.id AND r.state = 'final' AND j.value = n.id)`

export interface Due { id: string, ballots: number, register: number, manifestos: number }

/** Final elections with something past its period, and what each part holds. */
export async function duePrunes(): Promise<Due[]> {
  const keys = ['elections.retention.ballots', 'elections.retention.register', 'elections.retention.manifestos'] as const
  const [ballots, register, manifestos] = await Promise.all(keys.map(async k => nowMs() - (await useSetting(k) as number) * SECOND))
  return all<Due>(`SELECT e.id,
      CASE WHEN ${FINAL_AT} <= ?1 THEN (SELECT count(*) FROM elections_ballots b WHERE b.election_id = e.id) ELSE 0 END AS ballots,
      CASE WHEN ${FINAL_AT} <= ?2 THEN EXISTS (${LINKED}) ELSE 0 END AS register,
      CASE WHEN ${FINAL_AT} <= ?3 THEN (SELECT count(*) FROM (${UNSUCCESSFUL.replaceAll('?1', 'e.id')})) ELSE 0 END AS manifestos
    FROM elections_elections e WHERE e.state = 'final'
      AND ((${FINAL_AT} <= ?1 AND EXISTS (SELECT 1 FROM elections_ballots b WHERE b.election_id = e.id))
        OR (${FINAL_AT} <= ?2 AND EXISTS (${LINKED}))
        OR (${FINAL_AT} <= ?3 AND EXISTS (${UNSUCCESSFUL.replaceAll('?1', 'e.id')})))
    ORDER BY e.id LIMIT ?4`, ballots, register, manifestos, PAGE)
}

/** One election's prune in its own unit: each part only once its period has passed. */
export function pruneElection(unit: UnitView, due: Due): void {
  if (due.ballots) {
    unit.add({ sql: 'DELETE FROM elections_ballots WHERE election_id = ?', params: [due.id] })
    logEntry(unit, due.id, 'ballots-pruned', { figures: { ballots: due.ballots }, role: 'system' })
  }
  // A random id in place of the account: still counted, no longer anyone's (rule R4 after the period).
  if (due.register) unit.add({ sql: 'UPDATE elections_register SET account_id = \'acc_\' || lower(hex(randomblob(13))), added_by = NULL WHERE election_id = ?', params: [due.id] })
  if (due.manifestos) {
    unit.add({ sql: `UPDATE core_files SET state = 'deleted', deleted_at = ?2, purge_after = ?2 WHERE owner_type = '${PHOTO_OWNER}' AND slot = '${PHOTO_SLOT}'
      AND state IN ('pending', 'ready') AND owner_id IN (${UNSUCCESSFUL})`, params: [due.id, nowMs()] })
    unit.add({ sql: `UPDATE elections_nominations SET manifesto = NULL, updated_at = ?2 WHERE id IN (${UNSUCCESSFUL})`, params: [due.id, nowMs()] })
  }
  unit.audit({ action: 'update', record: ['elections.election', due.id], detail: { pruned: [due.ballots && 'ballots', due.register && 'register', due.manifestos && 'manifestos'].filter(Boolean) } })
}
