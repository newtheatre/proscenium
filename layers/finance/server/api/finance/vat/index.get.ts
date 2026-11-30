// FIN-07: the theatre's VAT for a range of days, opening on the last closed period.
import { can, defineRoute } from '#kit'
import { openingVatRange, vatRange, vatReport } from '../../../vat'

export default defineRoute({ ability: 'finance.ledger.view', rateLimit: 'default', input: vatRange }, async (_event, { input, actor }) => {
  const opening = await openingVatRange()
  return { report: await vatReport(input.from ?? opening.from, input.to ?? opening.to), canExport: (await can(actor, 'finance.ledger.export')).allowed }
})
