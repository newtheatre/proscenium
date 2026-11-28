// PD-09: a new position or character for a current team member; the credit follows unless unticked.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeInput, changeMember, requireMember } from '../../../../../team'

export default defineRoute({
  ability: 'productions.team.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: changeInput,
}, async (event, { input, record, unit }) => {
  await changeMember(unit.view(), await requireMember(record!.id, getRouterParam(event, 'member')!), input)
  return { ok: true }
})
