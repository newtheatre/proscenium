// Screen 2: an election's contests and, from the close of nominations, its candidates (N8). Public
// where results are public; otherwise for those who meet the electorate, and the console. A photo
// is served to the signed-in only (core's record access), so it is a path for them and null otherwise.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { contestsOf } from '../../../contests'
import { requireElection } from '../../../elections'
import { mayRead } from '../../../electorate'
import { candidatesOf } from '../../../nominations'
import { photosOf } from '../../../photos'

export default defineRoute({ public: true, rateLimit: 'default' }, async (event, { actor }) => {
  const election = await requireElection(getRouterParam(event, 'id', { decode: true })!)
  await mayRead(actor, election)
  const [contests, candidates] = await Promise.all([contestsOf(election.id), candidatesOf(election)])
  const photos = actor.kind === 'person' && candidates.length ? await photosOf('SELECT value FROM json_each(?1)', JSON.stringify(candidates.map(c => c.id))) : new Map<string, string>()
  return {
    election: { id: election.id, title: election.title, notice: election.notice, state: election.state, nominationsOpenAt: election.nominationsOpenAt, nominationsCloseAt: election.nominationsCloseAt, votingOpensAt: election.votingOpensAt, votingClosesAt: election.votingClosesAt },
    contests: contests.map(c => ({ id: c.id, kind: c.kind, title: c.title, motionText: c.motionText, seats: c.seats, candidates: candidates.filter(n => n.contestId === c.id).map(({ contestId: _, ...n }) => ({ ...n, photo: photos.get(n.id) ?? null })) })),
  }
})
