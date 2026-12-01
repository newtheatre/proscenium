// Merge suggestions (ID-49): every living account compared through duplicates.ts, less the pairs
// staff said are two people. Names only leave here; the reasons say what matched, never the value.
import { all, nowMs, refuse, type UnitView } from '#kit'
import { pairKey, suggestMerges, type Band, type Candidate, type Reason } from './duplicates'

export interface SuggestedSide { id: string, name: string | null, since: number, claimed: boolean, disabled: boolean }
export interface MergeSuggestion { keep: SuggestedSide, merge: SuggestedSide, band: Band, reasons: Reason[] }

const SHOWN = 50 // not-policy: one screen of suggestions, most likely first

interface AccountRow { id: string, name: string | null, preferred_name: string | null, phone: string | null, created_at: number, first_signed_in_at: number | null, disabled_at: number | null }

async function candidates(): Promise<{ list: Candidate[], rows: Map<string, AccountRow> }> {
  const accounts = await all<AccountRow>(
    'SELECT id, name, preferred_name, phone, created_at, first_signed_in_at, disabled_at FROM core_accounts WHERE merged_into_id IS NULL AND anonymised_at IS NULL',
  )
  const addresses = await all<{ account_id: string, address: string }>(
    'SELECT e.account_id, e.address FROM core_account_emails e JOIN core_accounts a ON a.id = e.account_id WHERE a.merged_into_id IS NULL AND a.anonymised_at IS NULL',
  )
  const byAccount = new Map<string, string[]>()
  for (const { account_id, address } of addresses) byAccount.set(account_id, [...(byAccount.get(account_id) ?? []), address])
  const rows = new Map(accounts.map(a => [a.id, a]))
  const list = accounts.map(a => ({ id: a.id, name: a.name, preferredName: a.preferred_name, phone: a.phone, addresses: byAccount.get(a.id) ?? [], createdAt: a.created_at, claimed: !!a.first_signed_in_at }))
  return { list, rows }
}

async function dismissedPairs(): Promise<Set<string>> {
  const rows = await all<{ account_a_id: string, account_b_id: string }>('SELECT account_a_id, account_b_id FROM core_merge_dismissals')
  return new Set(rows.map(r => pairKey(r.account_a_id, r.account_b_id)))
}

const side = (row: AccountRow): SuggestedSide => ({ id: row.id, name: row.name, since: row.created_at, claimed: !!row.first_signed_in_at, disabled: !!row.disabled_at })

/** The most likely pairs, or only those that include one account, and how many there are in all. */
export async function mergeSuggestions(accountId?: string): Promise<{ suggestions: MergeSuggestion[], total: number }> {
  const { list, rows } = await candidates()
  const found = suggestMerges(list, await dismissedPairs()).filter(s => !accountId || s.keep === accountId || s.merge === accountId)
  const suggestions = found.slice(0, SHOWN).map(s => ({ keep: side(rows.get(s.keep)!), merge: side(rows.get(s.merge)!), band: s.band, reasons: s.reasons }))
  return { suggestions, total: found.length }
}

async function livingPair(ids: readonly [string, string]): Promise<[string, string]> {
  const [a, b] = [...ids].sort() as [string, string]
  if (a === b) return refuse('core.merge-suggestion.same-account', 'Those are the same account.', { status: 400 })
  const found = await all<{ id: string }>('SELECT id FROM core_accounts WHERE id IN (?, ?) AND merged_into_id IS NULL AND anonymised_at IS NULL', a, b)
  if (found.length !== 2) return refuse('core.not-found', 'There is no such person.', { status: 404 })
  return [a, b]
}

/** Staff say two accounts are two people; the pair is not suggested again. Saying it twice changes nothing. */
export async function dismissSuggestion(unit: UnitView, actorId: string, ids: readonly [string, string]): Promise<void> {
  const [a, b] = await livingPair(ids)
  unit.add({ sql: 'INSERT INTO core_merge_dismissals (account_a_id, account_b_id, dismissed_by, dismissed_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', params: [a, b, actorId, nowMs()] })
  unit.audit({ action: 'create', record: ['core.account', a], detail: { mergeSuggestion: 'dismissed', otherAccountId: b } })
}

/** Undo of a dismissal: the pair may be suggested again. */
export async function restoreSuggestion(unit: UnitView, ids: readonly [string, string]): Promise<void> {
  const [a, b] = await livingPair(ids)
  unit.add({ sql: 'DELETE FROM core_merge_dismissals WHERE account_a_id = ? AND account_b_id = ?', params: [a, b] })
  unit.audit({ action: 'delete', record: ['core.account', a], detail: { mergeSuggestion: 'dismissed', otherAccountId: b } })
}
