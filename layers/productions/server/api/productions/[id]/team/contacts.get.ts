// PD-08: the team's contact sheet, read from Identity as it is drawn, for those who share.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { contactSheet } from '../../../../contacts'

export default defineRoute({
  ability: 'productions.team.view',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => contactSheet(actor, record!.id))
