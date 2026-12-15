// Parks a bar basket under a label or a number (BAR-15). The seller's ability is checked on the outlet in the service.
import { defineRoute } from '#kit'
import { parkInput, parkSale } from '../../../parking'

export default defineRoute({
  ability: 'bar.sale.sell',
  rateLimit: 'write',
  idempotent: true,
  input: parkInput,
}, async (_event, { input, unit }) => await parkSale(unit, input))
