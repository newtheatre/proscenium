// R5: who is entitled to vote now, counted from the holders of the electorate's facts (intersected),
// plus those officials let in, less those struck off. The base for turnout and a quorum share.
import { all, factHolders } from '#kit'
import { canonicalAccount } from '#modules/core'
import type { ElectionRow } from './elections'

const FACT = 'fact:'

export async function entitledAccounts(election: Pick<ElectionRow, 'id' | 'electorateRefs'>): Promise<Set<string>> {
  let held = null as Set<string> | null
  for (const ref of election.electorateRefs.filter(r => r.startsWith(FACT))) {
    const holders = await factHolders(ref.slice(FACT.length))
    if (holders === null) continue
    const these = new Set(await Promise.all(holders.map(id => canonicalAccount(id))))
    const before: Set<string> | null = held
    held = before === null ? these : new Set([...before].filter(id => these.has(id)))
  }
  const out = held ?? new Set<string>()
  const changed = await all<{ accountId: string, removed: number }>('SELECT account_id AS accountId, removed FROM elections_register WHERE election_id = ? AND (added_by IS NOT NULL OR removed = 1)', election.id)
  for (const row of changed) {
    const id = await canonicalAccount(row.accountId)
    if (row.removed) out.delete(id)
    else out.add(id)
  }
  return out
}

/** Which of these accounts (each a survivor) the electorate includes now, set-wise: a read per fact and one of the register. */
export async function entitledAmong(election: Pick<ElectionRow, 'id' | 'electorateRefs'>, accountIds: string[]): Promise<Set<string>> {
  if (!accountIds.length) return new Set()
  const scope = await all<{ id: string, alias: string }>('SELECT j.value AS id, a.id AS alias FROM json_each(?1) j JOIN core_accounts a ON a.id = j.value OR a.merged_into_id = j.value', JSON.stringify(accountIds))
  const owner = new Map(scope.map(r => [r.alias, r.id]))
  let held = null as Set<string> | null
  for (const ref of election.electorateRefs.filter(r => r.startsWith(FACT))) {
    const holders = await factHolders(ref.slice(FACT.length))
    if (holders === null) continue
    const these = new Set(holders.flatMap(h => owner.has(h) ? [owner.get(h)!] : []))
    const before: Set<string> | null = held
    held = before === null ? these : new Set([...before].filter(id => these.has(id)))
  }
  const out = held ?? new Set<string>()
  const changed = await all<{ accountId: string, removed: number }>(`SELECT account_id AS accountId, removed FROM elections_register
    WHERE election_id = ?1 AND (added_by IS NOT NULL OR removed = 1) AND account_id IN (SELECT value FROM json_each(?2)) ORDER BY removed`, election.id, JSON.stringify([...owner.keys()])) // exact-account: the list holds every account merged into each one asked about
  for (const row of changed) {
    const id = owner.get(row.accountId)!
    if (row.removed) out.delete(id)
    else out.add(id)
  }
  return out
}
