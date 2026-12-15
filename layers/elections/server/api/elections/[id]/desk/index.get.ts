// Screen 15: the meeting desk's figures, turnout and each contest's papers or show of hands (R4).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireElection } from '../../../../elections'
import { deskView } from '../../../../meeting'

export default defineRoute({
  ability: 'elections.register.check-in',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record }) => deskView(await requireElection(record!.id)))
