// productions.stage-management (part 3): a current position in the stage-management department.
import { defineFact } from '#kit'
import { holdsTeamFact, teamFactHolders } from '../team-facts'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  if (record && record.type !== 'core.production') return false
  return holdsTeamFact('stage-management', actor.accountId, record?.id)
}, {
  holders: async record => teamFactHolders('stage-management', record?.type === 'core.production' ? record.id : undefined),
})
