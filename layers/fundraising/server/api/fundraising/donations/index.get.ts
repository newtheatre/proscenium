// C2 Donations: gifts newest first, filtered from the address and searched by reference or donor.
import { getQuery } from 'nuxt/server'
import { defineRoute, readListQuery, searchWords } from '#kit'
import source from '../../../lists/donations'
import { listDonations } from '../../../donations'

export default defineRoute({ ability: 'fundraising.donation.view', rateLimit: 'default' }, async (event) => {
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const typed = ((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim()
  const read = await readListQuery({ ...query, q: undefined }, source)
  const { words, ignoredWords, searchTooShort } = searchWords(typed)
  const { rows, total } = await listDonations(read, words)
  return { rows, total, dropped: read.dropped, ignoredWords, searchTooShort }
})
