// Contract for elections.method (part 4): a counting method. `count` is pure, with no clock, no
// randomness and no reads, so the same ballots and tie draws always give the same stages and outcome.

/** One contest as a method sees it: the seats, the options on the paper, and any excluded before stage 1. */
export interface CountContest {
  seats: number
  options: string[]
  /** Candidates who withdrew after voting opened (N7): on the paper, excluded before the first stage. */
  excluded: string[]
  threshold: 'majority' | 'two-thirds' | 'three-quarters' | null
}

export interface CountBallot { choices: string[], spoilt: boolean }

/** A lot already drawn (C5): at this stage, among these options, the lot favoured `chosen`. */
export interface TieDraw { stage: number, among: string[], chosen: string }

/** A tie the rules cannot break: the count stops until the returning officer draws a lot. */
export interface TieNeeded { stage: number, among: string[], purpose: 'elect' | 'exclude' | 'surplus' }

export interface CountOutcome {
  /** Elected options in order of election, RON included where it was elected. */
  elected: string[]
  /** Seats left empty: RON elected, or too few candidates. */
  unfilled: number
  /** Motions only. */
  carried?: boolean
}

export interface CountResult {
  stages: Record<string, unknown>[]
  outcome: CountOutcome
  /** STV only, in hundred-thousandths of a vote. */
  quota?: number
  tieNeeded?: TieNeeded
}

export interface CountingMethod {
  id: string
  /** Stored with each count, so a recount years later uses the same rules. */
  version: string
  ballot: 'ranked' | 'marks' | 'motion'
  /** What is wrong with one ballot's choices, or null; an empty list is a blank ballot. */
  validate: (choices: string[], contest: Pick<CountContest, 'seats' | 'options'>) => string | null
  count: (ballots: CountBallot[], contest: CountContest, ties: TieDraw[]) => CountResult
}
