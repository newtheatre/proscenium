// The address of a list whose search the route applies: the kit reads the filters, sort and page,
// and splits the typed words as it would for its own index.
import { getQuery, type RequestEvent } from 'nuxt/server'
import { readListQuery, searchWords, type ListSource } from '#kit'
import type { ListDeclaration } from '#kit/list-declaration'

export async function readSearched<L extends ListDeclaration>(event: RequestEvent, source: ListSource<L>) {
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const read = await readListQuery({ ...query, q: undefined }, source)
  const { words, ignoredWords, searchTooShort } = searchWords(((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim())
  return { read, words, said: { dropped: read.dropped, ignoredWords, searchTooShort } }
}
