// One list entry by hand (V19): found by its value, or by the name on it, and removed. An entry a
// membership was verified by is kept as that record, ended the day before and without its name.
import { all, today, type UnitView } from '#kit'
import { addDays } from './dates'

/** Removes the entry the value's hash or its id names. */
export async function removeEntry(unit: UnitView, listId: string, by: { hash: string } | { id: string }): Promise<void> {
  const [column, value] = 'hash' in by ? ['key_hash', by.hash] : ['id', by.id]
  const used = 'id IN (SELECT entry_id FROM membership_verifications WHERE entry_id IS NOT NULL)'
  unit.add({ sql: `UPDATE membership_verification_entries SET ends_on = ?3, holder_name = NULL WHERE list_id = ?1 AND ${column} = ?2 AND ${used}`, params: [listId, value, addDays(await today(), -1)] })
  unit.add({ sql: `DELETE FROM membership_verification_entries WHERE list_id = ?1 AND ${column} = ?2 AND NOT ${used}`, params: [listId, value] })
  unit.add({ sql: 'UPDATE membership_verification_lists SET entry_count = (SELECT count(*) FROM membership_verification_entries WHERE list_id = ?1) WHERE id = ?1', params: [listId] })
  unit.audit({ action: 'update', record: ['membership.verification-list', listId], detail: { entry: 'removed' } })
}

export interface NamedEntry { id: string, name: string, endsOn: string | null, claimed: boolean }

/** The most entries one search by name returns. */
export const NAME_MATCHES = 20 // not-policy: a bound on one search's answer

/** Entries whose name holds every word typed, ignoring case: never the reference or address itself. */
export async function entriesByName(listId: string, typed: string): Promise<NamedEntry[]> {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = await all<{ id: string, name: string, endsOn: string | null, claimed: number }>(
    `SELECT id, holder_name AS name, ends_on AS endsOn, used_by IS NOT NULL AS claimed FROM membership_verification_entries
      WHERE list_id = ?1 AND holder_name IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM json_each(?2) w WHERE instr(lower(holder_name), w.value) = 0)
      ORDER BY lower(holder_name), id LIMIT ?3`,
    listId, JSON.stringify(words), NAME_MATCHES,
  )
  return rows.map(r => ({ ...r, claimed: !!r.claimed }))
}
