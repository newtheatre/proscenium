// PD-02: add a person to the team, with their credit, in one unit.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { getProduction } from '#modules/core'
import { addInput, addMember } from '../../../../team'

export default defineRoute({
  ability: 'productions.team.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: addInput,
}, async (_event, { actor, input, record, unit }) => {
  await getProduction(record!.id)
  return addMember(unit.view(), actor, record!.id, input)
})
