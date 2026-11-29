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
