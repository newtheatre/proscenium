// productions.stage-management (part 3): a current position in the stage-management department.
import { defineFact } from '#kit'
import { holdsTeamFact, productionOfRecord, teamFactHolders } from '../team-facts'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const production = await productionOfRecord(record)
  return production !== null && holdsTeamFact('stage-management', actor.accountId, production)
}, {
  holders: async (record) => {
    const production = await productionOfRecord(record)
    return production === null ? [] : teamFactHolders('stage-management', production)
  },
})
