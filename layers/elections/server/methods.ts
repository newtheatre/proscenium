// The counting methods (elections.method, C2) and the ballot checks Elections' own four share (B4).
// An empty list is a blank ballot under every method.
import { usePoint } from '#kit'
import type { CountContest, CountingMethod, CountResult } from './points/method'

export const RON = 'ron'
export const ANSWERS = ['yes', 'no', 'abstain'] as const

export interface PaperContest { method: string, seats: number, options: string[] }

type Validate = CountingMethod['validate']

export const distinctKnown: Validate = (choices, contest) => {
  if (new Set(choices).size !== choices.length) return 'A choice is repeated.'
  return choices.every(c => contest.options.includes(c)) ? null : 'A choice is not on the paper.'
}

export const atMostSeats: Validate = (choices, contest) => distinctKnown(choices, contest) ?? (choices.length > contest.seats ? `Mark at most ${contest.seats}.` : null)

export const oneAnswer: Validate = choices => choices.length <= 1 && choices.every(c => (ANSWERS as readonly string[]).includes(c)) ? null : 'Choose yes, no or abstain.'

/** C3: a seat RON wins is reported unfilled, as is any seat the count could not fill. */
export function withUnfilled(result: CountResult, contest: CountContest): CountResult {
  const filled = result.outcome.elected.filter(id => id !== RON).length
  return { ...result, outcome: { ...result.outcome, unfilled: result.tieNeeded ? 0 : contest.seats - filled } }
}

export async function methodById(id: string): Promise<CountingMethod | null> {
  return (await usePoint<CountingMethod>('elections.method')).map(c => c.value).find(m => m?.id === id) ?? null
}

/** What is wrong with one contest's choices, or null when the ballot is good. */
export async function invalidChoices(choices: string[], contest: PaperContest): Promise<string | null> {
  const method = await methodById(contest.method)
  return method ? method.validate(choices, contest) : 'This contest cannot be voted in.'
}
