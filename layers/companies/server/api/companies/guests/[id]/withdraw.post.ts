// Rule L4 (CO-28): a contact withdraws a guest before the deadline, the box office at any time; their tickets are cancelled.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { can, defineRoute, refuse } from '#kit'
import { requireGuest, withdrawGuest } from '../../../../guests'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', idempotent: true, input: z.object({}).strict() }, async (event, { actor, unit }) => {
  const guest = await requireGuest(getRouterParam(event, 'id', { decode: true }) ?? '')
  const record = ['companies.engagement', guest.engagementId] as const
  const staff = (await can(actor, 'companies.allocation.manage', record)).allowed
  if (!staff && !(await can(actor, 'companies.guest.name', record)).allowed)
    refuse('core.access.denied', 'You cannot withdraw guests for this engagement.', { status: 403 })
  await withdrawGuest(unit, actor, guest, { staff })
  return { withdrawn: true }
})
