// S15: the VAT figures for a range, and whether the viewer may record a relief claim (IE-41).
import { can, defineRoute } from '#kit'
import { vatReport } from '../../../vat'
import { rangeFor, vatRange } from '../../../vat-input'

export default defineRoute({ ability: 'invoicing.invoice.view', rateLimit: 'default', input: vatRange }, async (_event, { input, actor }) => {
  const { from, to } = await rangeFor(actor, input)
  return { report: await vatReport(from, to), canClaim: (await can(actor, 'invoicing.vat.claim')).allowed }
})
