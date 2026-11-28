// productions.team-member (part 3): a current position on the production's team.
import { defineFact } from '#kit'
import { holdsTeamFact, teamFactHolders } from '../team-facts'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  if (record && record.type !== 'core.production') return false
  return holdsTeamFact('member', actor.accountId, record?.id)
}, {
  holders: async record => teamFactHolders('member', record?.type === 'core.production' ? record.id : undefined),
})
