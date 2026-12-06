// Screen 9: the results, from declaration, to the results audience: everyone where public,
// otherwise those who meet the electorate, and the console.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, refuse } from '#kit'
import { requireElection } from '../../../elections'
import { mayRead } from '../../../electorate'
import { mayChallengeNow } from '../../../challenges'
import { resultsOf } from '../../../results'

export default defineRoute({ public: true, rateLimit: 'default' }, async (event, { actor }) => {
  const election = await requireElection(getRouterParam(event, 'id', { decode: true })!)
  await mayRead(actor, election)
  if (election.state !== 'declared' && election.state !== 'final') refuse('elections.results.not-yet', 'Results are not declared yet.', { status: 404 })
  const found = await resultsOf(election)
  const mayChallenge = await mayChallengeNow(actor, election, found.results)
  return { state: election.state, ...found, mayChallenge }
})
