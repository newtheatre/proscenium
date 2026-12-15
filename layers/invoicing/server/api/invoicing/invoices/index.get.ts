// S1 Invoices: drafts and what is owed by when it falls due, searched by number, party or reference.
// Each row says what its menu may offer the viewer.
import { can, defineRoute } from '#kit'
import source from '../../../lists/invoices'
import { readSearched } from '../../../list-read'
import { listInvoices } from '../../../invoices'

export default defineRoute({ ability: 'invoicing.invoice.view', rateLimit: 'default' }, async (event, { actor }) => {
  const { read, words, said } = await readSearched(event, source)
  const abilities = ['invoicing.invoice.issue', 'invoicing.payment.record', 'invoicing.invoice.credit', 'invoicing.invoice.draft'] as const
  const [send, pay, credit, canDraft] = await Promise.all(abilities.map(async a => (await can(actor, a)).allowed))
  const { rows, total } = await listInvoices(read, words, { send: !!send, pay: !!pay, credit: !!credit })
  return { rows, total, ...said, canDraft }
})
