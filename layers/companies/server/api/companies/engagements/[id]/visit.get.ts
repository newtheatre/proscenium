// Your engagement's to-do, dates and sales (CO-20), for staff who may view it and for the company's live contacts.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, refuse } from '#kit'
import { requireEngagement } from '../../../../engagements'
import { engagementVisit } from '../../../../visit'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => {
  const record = ['companies.engagement', getRouterParam(event, 'id', { decode: true }) ?? ''] as const
  if (!(await can(actor, 'companies.engagement.view', record)).allowed && !(await can(actor, 'companies.engagement.view-own', record)).allowed)
    refuse('core.access.denied', 'You cannot see this engagement.', { status: 403 })
  return engagementVisit(actor, await requireEngagement(record[1]))
})
