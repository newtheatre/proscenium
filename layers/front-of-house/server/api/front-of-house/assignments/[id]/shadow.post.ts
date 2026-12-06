// FH-51 (SH2): the lead ticks, or clears, Shadowed for someone checked in as a shadow tonight.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { confirmShadow } from '../../../../shadowing'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ confirmed: z.boolean() }).strict(),
}, async (event, { actor, input, unit }) => {
  await confirmShadow(unit.view(), actor, { assignmentId: getRouterParam(event, 'id', { decode: true })!, confirmed: input.confirmed })
  return { confirmed: input.confirmed }
})
