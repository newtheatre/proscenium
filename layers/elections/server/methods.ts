// The counting methods Elections ships (C2) and how each checks a ballot's choices (B4). An empty
// list is a blank ballot under every method. Counting lands with EL-09.
export const RON = 'ron'
export const ANSWERS = ['yes', 'no', 'abstain'] as const

export interface PaperContest { method: string, seats: number, options: string[] }

type Validate = (choices: string[], contest: PaperContest) => string | null

const distinctKnown: Validate = (choices, contest) => {
  if (new Set(choices).size !== choices.length) return 'A choice is repeated.'
  return choices.every(c => contest.options.includes(c)) ? null : 'A choice is not on the paper.'
}

const VALIDATE: Record<string, Validate> = {
  stv: distinctKnown,
  approval: distinctKnown,
  plurality: (choices, contest) => distinctKnown(choices, contest) ?? (choices.length > contest.seats ? `Mark at most ${contest.seats}.` : null),
  motion: choices => choices.length <= 1 && choices.every(c => (ANSWERS as readonly string[]).includes(c)) ? null : 'Choose yes, no or abstain.',
}

/** What is wrong with one contest's choices, or null when the ballot is good. */
export function invalidChoices(choices: string[], contest: PaperContest): string | null {
  const validate = VALIDATE[contest.method]
  return validate ? validate(choices, contest) : 'This contest cannot be voted in.'
}
