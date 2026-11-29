// productions.team-member (part 3): a current position on the production's team.
import { defineFact } from '#kit'
import { holdsTeamFact, productionOfRecord, teamFactHolders } from '../team-facts'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const production = await productionOfRecord(record)
  return production !== null && holdsTeamFact('member', actor.accountId, production)
}, {
  holders: async (record) => {
    const production = await productionOfRecord(record)
    return production === null ? [] : teamFactHolders('member', production)
  },
})
