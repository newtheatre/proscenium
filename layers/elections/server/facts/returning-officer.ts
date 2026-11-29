// elections.returning-officer (part 6): a live appointment to the election in hand (a deputy counts as returning officer), or to any when none is.
import { defineFact } from '#kit'
import { electionOf } from '../election-of'
import { holdsRole, roleHolders } from '../officials'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const election = await electionOf(record)
  return election !== null && holdsRole(actor.accountId, 'returning-officer', election)
}, {
  holders: async (record) => {
    const election = await electionOf(record)
    return election === null ? [] : [...new Set(await roleHolders('returning-officer', election))]
  },
})
