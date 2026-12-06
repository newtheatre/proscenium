// Changes an application's details, or moves it on: draft, submit, award, decline, withdraw or close (part 3).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { grantFields, grantStep, moveGrant, requireGrant, updateGrant } from '../../../../grants'

export default defineRoute({
  ability: 'fundraising.grant.manage',
  record: event => ['fundraising.grant', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.union([grantFields, grantStep]),
}, async (_event, { input, record, unit }) => {
  const grant = await requireGrant(record!.id)
  if ('step' in input) await moveGrant(unit.view(), grant, input)
  else await updateGrant(unit.view(), grant, input)
  return { grantId: grant.id }
})
