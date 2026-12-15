// S1: the production's team, current and left, with the positions to add people to.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { teamPage } from '../../../../views'

export default defineRoute({
  ability: 'productions.team.view',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => teamPage(actor, record!.id))
