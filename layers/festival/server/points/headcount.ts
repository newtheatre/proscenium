// Contract for festival.headcount (spec part 4): the door's figures for performances, for control and
// attendance. Box office answers from its door counts (BO-73, BO-74).

export interface HeadcountFigures {
  /** Tickets scanned at the door. */
  admitted: number
  walkUps: number
  in: number
  out: number
  inside: number
  capacity: number | null
}

export interface Headcount {
  /** The figures for each performance that has any, ids at most 90 at a time. Reads only. */
  counts: (performanceIds: readonly string[]) => Promise<Record<string, HeadcountFigures>>
}
