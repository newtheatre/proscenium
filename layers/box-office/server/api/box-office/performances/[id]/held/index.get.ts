// Ticket money still held for a performance, and the bookings still holding tickets for it, so a
// cancelled one can be refunded or kept (after-sale review L2).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { heldFor } from '../../../../../held'

export default defineRoute({
  ability: 'box-office.performance.manage',
  record: event => ['core.performance', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record }) => heldFor(record!.id!))
