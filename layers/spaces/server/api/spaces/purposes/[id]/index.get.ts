// One purpose for its own page (SP-07): the purpose, the theatre's limits it falls back to, the
// requirements to choose from, and the rooms and resources that take it (SP-09).
import { getRouterParam } from 'h3'
import { defineRoute, requirements } from '#kit'
import { offeredForRooms, purposeFallbacks, purposeRow, roomsTaking } from '../../../../setup'

export default defineRoute({ ability: 'spaces.purpose.manage', rateLimit: 'default' }, async (event) => {
  const purpose = await purposeRow(getRouterParam(event, 'id')!)
  const [fallbacks, rooms, requirementChoices] = await Promise.all([purposeFallbacks(), roomsTaking(purpose.id), requirements.choices(purpose.requirements, offeredForRooms)])
  return { purpose, fallbacks, requirementChoices, rooms }
})
