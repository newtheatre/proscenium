// productions.team-lead (part 3): a current lead position on the production's team.
import { defineFact } from '#kit'
import { holdsTeamFact, productionOfRecord, teamFactHolders } from '../team-facts'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const production = await productionOfRecord(record)
  return production !== null && holdsTeamFact('lead', actor.accountId, production)
}, {
  holders: async (record) => {
    const production = await productionOfRecord(record)
    return production === null ? [] : teamFactHolders('lead', production)
  },
})
