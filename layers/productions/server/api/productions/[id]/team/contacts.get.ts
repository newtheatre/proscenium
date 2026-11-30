// PD-08: the team's contact sheet, read from Identity as it is drawn, for those who share.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { contactSheet } from '../../../../contacts'

export default defineRoute({
  ability: 'productions.team.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => contactSheet(actor, record!.id))
