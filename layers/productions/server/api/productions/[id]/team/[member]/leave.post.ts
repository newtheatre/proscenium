// PD-02: a team member leaves; the row stays, and the credit too unless "Remove the credit" is ticked.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { leaveInput, leaveTeam, requireMember } from '../../../../../team'

export default defineRoute({
  ability: 'productions.team.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: leaveInput,
}, async (event, { input, record, unit }) => leaveTeam(unit.view(), await requireMember(record!.id, getRouterParam(event, 'member', { decode: true })!), input))
