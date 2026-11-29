// A motion (C2): carried when yes over yes and no meets the threshold; abstentions and blanks are
// shown but not counted.
import type { CountBallot, CountContest, CountResult } from '../points/method'

const MEETS: Record<NonNullable<CountContest['threshold']>, (yes: number, cast: number) => boolean> = {
  'majority': (yes, cast) => yes * 2 > cast, // not-policy: more than half
  'two-thirds': (yes, cast) => yes * 3 >= cast * 2, // not-policy: two thirds
  'three-quarters': (yes, cast) => yes * 4 >= cast * 3, // not-policy: three quarters
}

export function countMotion(ballots: CountBallot[], contest: CountContest): CountResult {
  const totals = { yes: 0, no: 0, abstain: 0 }
  for (const ballot of ballots) {
    const choice = ballot.choices[0] as keyof typeof totals | undefined
    if (!ballot.spoilt && choice && choice in totals) totals[choice]++
  }
  const cast = totals.yes + totals.no
  const carried = cast > 0 && MEETS[contest.threshold ?? 'majority'](totals.yes, cast)
  return { stages: [{ stage: 1, kind: 'motion', totals }], outcome: { elected: [], unfilled: 0, carried } }
}
