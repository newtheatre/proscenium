// COM-06: leave a list joined signed out with an address now verified on this account.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { leaveByAddress } from '../../../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: z.object({}).strict() }, async (event, { actor, unit }) => {
  await leaveByAddress(unit.view(), actor, getRouterParam(event, 'id') ?? '')
  return { left: true }
})
