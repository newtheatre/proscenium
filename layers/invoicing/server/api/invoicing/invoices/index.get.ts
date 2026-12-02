// S1 Invoices: drafts and what is owed by when it falls due, searched by number, party or reference.
// Each row says what its menu may offer the viewer.
import { getQuery } from 'h3'
import { can, defineRoute, readListQuery, searchWords } from '#kit'
import source from '../../../lists/invoices'
import { listInvoices } from '../../../invoices'

export default defineRoute({ ability: 'invoicing.invoice.view', rateLimit: 'default' }, async (event, { actor }) => {
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const typed = ((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim()
  const read = await readListQuery({ ...query, q: undefined }, source)
  const { words, ignoredWords, searchTooShort } = searchWords(typed)
  const abilities = ['invoicing.invoice.issue', 'invoicing.payment.record', 'invoicing.invoice.credit', 'invoicing.invoice.draft'] as const
  const [send, pay, credit, canDraft] = await Promise.all(abilities.map(async a => (await can(actor, a)).allowed))
  const { rows, total } = await listInvoices(read, words, { send: !!send, pay: !!pay, credit: !!credit })
  return { rows, total, dropped: read.dropped, ignoredWords, searchTooShort, canDraft }
})
