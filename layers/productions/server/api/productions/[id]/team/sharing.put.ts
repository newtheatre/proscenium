// PD-08: my own switch to show my email and phone on this production's contact sheet; nobody else's.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { setSharing, sharingInput } from '../../../../contacts'

export default defineRoute({
  ability: 'productions.team.view',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: sharingInput,
}, async (_event, { actor, input, record, unit }) => {
  await setSharing(unit.view(), actor, record!.id, input)
  return { sharing: input.share }
})
