// Decline a complimentary request (BO-63). Never your own.
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute, refuse } from '#kit'
import { closeComps, compById } from '../../../../comps'
import { tellCompany } from '../../../../company-comps'

export default defineRoute({
  ability: 'box-office.comp.approve',
  record: event => ['box-office.comp-request', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => {
  const request = await compById(record!.id!)
  if (!request) refuse('box-office.comp.not-found', 'There is no such request.', { status: 404 })
  await closeComps(unit.view(), request, 'declined')
  await tellCompany(unit.view(), request.id, 'declined')
  return { state: 'declined' }
})
