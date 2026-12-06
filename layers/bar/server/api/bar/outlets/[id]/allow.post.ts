// Allows a seller who does not meet the outlet's sell requirement to sell there for its open opening
// (BAR-23); never oneself. The ability is checked in the service, on the outlet.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { allowSeller, overrideInput } from '../../../../sell-requirement'

export default defineRoute({
  ability: 'bar.sale.override-requirement',
  record: event => ['bar.outlet', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: overrideInput,
}, async (_event, { input, record, unit, actor }) => await allowSeller(unit, actor, record!.id, input))
