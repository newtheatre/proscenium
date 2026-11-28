// The person search K5 and K7 share: Identity's findAccounts when the words are long enough, never
// Training's own search over accounts (part 5, "Help and setup").
import { searchWords, type Actor, type UnitView } from '#kit'
import { findAccounts } from '#modules/core'
import type { SQL } from 'drizzle-orm'
import { recordsList } from '../shared/lists'

export async function personSearch(unit: UnitView, actor: Actor, typed: string): Promise<{ found?: SQL, ignoredWords: string[], searchTooShort: boolean }> {
  const { words, ignoredWords, searchTooShort } = searchWords(typed)
  return { found: words.length ? await findAccounts(unit, actor, typed, recordsList.id) : undefined, ignoredWords, searchTooShort }
}

export const typedOf = (query: Record<string, string | string[] | undefined>) => ((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim()
