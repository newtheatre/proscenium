// S3 Bills: those not yet paid by when they fall due, searched by number or supplier. An approver's
// "Waiting for my approval" never holds a bill they logged (I-10).
import { can, defineRoute } from '#kit'
import source from '../../../lists/bills'
import { readSearched } from '../../../list-read'
import { listBills } from '../../../bills'

export default defineRoute({ ability: 'invoicing.bill.view', rateLimit: 'default' }, async (event, { actor }) => {
  const { read, words, said } = await readSearched(event, source)
  const { rows, total, canApprove } = await listBills(actor, read, words)
  return { rows, total, ...said, canApprove, canLog: (await can(actor, 'invoicing.bill.log')).allowed }
})
