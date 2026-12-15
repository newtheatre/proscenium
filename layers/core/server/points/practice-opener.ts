// Contract for core.practice-opener (PM-12, PM-S1): the course and lesson through which a person reaches
// each scenario, so the practice list can name it. Training contributes it; core never reads its tables.
import type { Actor } from '#kit'

export interface PracticeOpening {
  scenarioId: string
  /** The course's title, as its learners see it. */
  course: string
  /** Its number among the course's lessons, from 1; other kinds of step are not counted. */
  lesson: number
}

export interface PracticeOpener {
  /** Every opening for `actor`, best first: core keeps the first it meets for each scenario. */
  openedBy: (actor: Actor) => Promise<PracticeOpening[]>
}
