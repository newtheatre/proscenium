// Ticket money still held for a performance, and the bookings still holding tickets for it, so a
// cancelled one can be refunded or kept (after-sale review L2). Keeping is a finance decision.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { heldFor } from '../../../../../held'

export default defineRoute({
  ability: 'box-office.performance.manage',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record, actor }) => ({ ...await heldFor(record!.id!), mayKeep: (await can(actor, 'finance.period.close')).allowed }))
