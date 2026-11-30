// An engagement's guest places and guests (CO-27, CO-28), for the box office and the company's contacts.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, refuse, usePoint } from '#kit'
import { requireEngagement } from '../../../../engagements'
import { guestPlaces } from '../../../../views'
import type { GuestPlaces } from '../../../../../shared/views'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }): Promise<GuestPlaces> => {
  const record = ['companies.engagement', getRouterParam(event, 'id', { decode: true }) ?? ''] as const
  const [view, own, manage, name] = await Promise.all((['companies.engagement.view', 'companies.engagement.view-own', 'companies.allocation.manage', 'companies.guest.name'] as const)
    .map(a => can(actor, a, record).then(d => d.allowed)))
  if (!view && !own) refuse('core.access.denied', 'You cannot see this engagement.', { status: 403 })
  const engagement = await requireEngagement(record[1])
  return {
    allocations: await guestPlaces(engagement.id),
    canName: !!(name || manage),
    canManage: !!manage,
    issuer: (await usePoint('companies.guest-issuer')).length > 0,
  }
})
