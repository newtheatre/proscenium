// S10: what this organiser may turn a time found for these groups into.
import { defineRoute } from '#kit'
import { targetsQuery } from '../../../inputs'
import { meetingReplaced, offeredTargets } from '../../../targets'

export default defineRoute({ ability: 'availability.find.use', rateLimit: 'default', input: targetsQuery },
  async (_event, { actor, input }) => ({ targets: await offeredTargets(actor, input.groupIds), replacesMeeting: await meetingReplaced(input.groupIds) }))
