// Contract for elections.subject (part 4): what a seat contest fills. The contribution's id is the
// reference's kind, so a contest's subject_ref is `<id>:<record id>`; Elections never reads the owner's tables.
import type { UnitView } from '#kit'

/** A final result as the owner applies it: the winners in order of election, and the term they take. */
export interface SubjectResult {
  resultId: string
  contestId: string
  elected: { accountId: string, order: number }[]
  unfilled: number
  termFrom: string | null
  termTo: string | null
  /** Who the terms are recorded by: the returning officer, or whoever applies the result later. */
  by: string
}

export interface ElectionSubject {
  label: string
  options: (search?: string) => Promise<{ ref: string, label: string }[]>
  describe: (ref: string) => Promise<{ label: string, href?: string } | null>
  seats: (ref: string) => Promise<number>
  candidateRefs: (ref: string) => Promise<string[]>
  term: (ref: string) => Promise<{ from: string, to: string | null } | null>
  /** Adds statements to the unit that makes the result final; never commits. A refusal names who clashes. */
  apply: (unit: UnitView, ref: string, result: SubjectResult) => Promise<void>
}
