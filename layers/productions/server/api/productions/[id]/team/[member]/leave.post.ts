// PD-02: a team member leaves; the row stays, and the credit too unless "Remove the credit" is ticked.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { leaveInput, leaveTeam, requireMember } from '../../../../../team'

export default defineRoute({
  ability: 'productions.team.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: leaveInput,
}, async (event, { input, record, unit }) => leaveTeam(unit.view(), await requireMember(record!.id, getRouterParam(event, 'member')!), input))
