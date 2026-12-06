// CO-14: the room bookings a hire is for, as Spaces has them now, and whether this person may change them.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { requireEngagement } from '../../../../engagements'
import { hireBookings, hireSource } from '../../../../hires'

export default defineRoute({
  ability: 'companies.engagement.view',
  record: event => ['companies.engagement', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const engagement = await requireEngagement(record!.id)
  const source = await hireSource()
  return {
    inUse: !!source,
    bookings: await hireBookings(engagement.id, source),
    canManage: (await can(actor, 'companies.engagement.manage', ['companies.engagement', engagement.id])).allowed && !['cancelled', 'settled'].includes(engagement.state),
  }
})
