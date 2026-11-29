// Plurality (block vote) and approval (C2): one stage of marks; the most marks win, and a tie at the
// last seat is drawn by lot, one draw a seat (C5).
import type { CountBallot, CountContest, CountResult, TieDraw } from '../points/method'
import { lot, NeedTie } from './ties'

export function countMarks(ballots: CountBallot[], contest: CountContest, ties: TieDraw[]): CountResult {
  const standing = contest.options.filter(id => !contest.excluded.includes(id))
  const totals: Record<string, number> = Object.fromEntries(standing.map(id => [id, 0]))
  for (const ballot of ballots) {
    if (ballot.spoilt) continue
    for (const choice of ballot.choices) if (choice in totals) totals[choice]!++
  }
  const elected: string[] = []
  const stages = [{ stage: 1, kind: 'marks', totals }]
  let left = [...standing].sort((a, b) => totals[b]! - totals[a]! || a.localeCompare(b))
  try {
    while (elected.length < contest.seats && left.length) {
      const top = totals[left[0]!]!
      const tied = left.filter(id => totals[id] === top)
      const seats = contest.seats - elected.length
      const chosen = tied.length <= seats ? tied : [lot(ties, { stage: 1, among: tied, purpose: 'elect' })]
      elected.push(...chosen)
      left = left.filter(id => !chosen.includes(id))
    }
  }
  catch (error) {
    if (error instanceof NeedTie) return { stages, outcome: { elected, unfilled: 0 }, tieNeeded: error.tie }
    throw error
  }
  return { stages, outcome: { elected, unfilled: 0 } }
}
