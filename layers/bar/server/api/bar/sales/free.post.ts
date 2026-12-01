// Completes a bar basket that totals zero, with no payment (BAR-20). The seller's ability is checked
// on the outlet in the service, as for a paid sale.
import { defineRoute } from '#kit'
import { completeFree } from '../../../free-sale'
import { panelInput } from '../../../selling'

export default defineRoute({
  ability: 'bar.sale.sell',
  rateLimit: 'write',
  idempotent: true,
  input: panelInput,
}, async (_event, { input, unit }) => await completeFree(unit, input))
