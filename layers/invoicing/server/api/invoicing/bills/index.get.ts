// S3 Bills: those not yet paid by when they fall due, searched by number or supplier. An approver's
// "Waiting for my approval" never holds a bill they logged (I-10).
import { getQuery } from 'h3'
import { can, defineRoute, readListQuery, searchWords } from '#kit'
import source from '../../../lists/bills'
import { listBills } from '../../../bills'

export default defineRoute({ ability: 'invoicing.bill.view', rateLimit: 'default' }, async (event, { actor }) => {
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const typed = ((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim()
  const read = await readListQuery({ ...query, q: undefined }, source)
  const { words, ignoredWords, searchTooShort } = searchWords(typed)
  const { rows, total, canApprove } = await listBills(actor, read, words)
  return { rows, total, dropped: read.dropped, ignoredWords, searchTooShort, canApprove, canLog: (await can(actor, 'invoicing.bill.log')).allowed }
})
