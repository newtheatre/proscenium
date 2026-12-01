// Contract for core.practice-opener (PM-12, PM-S1): the course and lesson through which a person reaches
// each scenario, so the practice list can name it. Training contributes it; core never reads its tables.
import type { Actor } from '#kit'

export interface PracticeOpening {
  scenarioId: string
  /** The course's title, as its learners see it. */
  course: string
  /** The lesson's place in the course, counted from 1. */
  lesson: number
}

export interface PracticeOpener {
  /** Every opening for `actor`, best first: core keeps the first it meets for each scenario. */
  openedBy: (actor: Actor) => Promise<PracticeOpening[]>
}
