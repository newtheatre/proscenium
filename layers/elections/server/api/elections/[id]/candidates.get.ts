// Screen 2: an election's contests and, from the close of nominations, its candidates (N8). Public
// where results are public; otherwise for those who meet the electorate, and the console.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { contestsOf } from '../../../contests'
import { requireElection } from '../../../elections'
import { mayRead } from '../../../electorate'
import { candidatesOf } from '../../../nominations'

export default defineRoute({ public: true, rateLimit: 'default' }, async (event, { actor }) => {
  const election = await requireElection(getRouterParam(event, 'id', { decode: true })!)
  await mayRead(actor, election)
  const [contests, candidates] = await Promise.all([contestsOf(election.id), candidatesOf(election)])
  return {
    election: { id: election.id, title: election.title, notice: election.notice, state: election.state, nominationsOpenAt: election.nominationsOpenAt, nominationsCloseAt: election.nominationsCloseAt, votingOpensAt: election.votingOpensAt, votingClosesAt: election.votingClosesAt },
    contests: contests.map(c => ({ id: c.id, kind: c.kind, title: c.title, motionText: c.motionText, seats: c.seats, candidates: candidates.filter(n => n.contestId === c.id).map(({ contestId: _, ...n }) => n) })),
  }
})
