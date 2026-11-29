// Reopens a repaired fault whose repair did not hold (INV-37); an unsafe one takes the item out again.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { reopenFault } from '../../../../faults'

export default defineRoute({
  ability: 'inventory.fault.manage',
  record: event => ['inventory.fault', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { unit, actor }) => {
  const faultId = getRouterParam(event, 'id', { decode: true })!
  await reopenFault(unit.view(), actor, faultId)
  return { faultId }
})
