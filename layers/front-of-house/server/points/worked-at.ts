// Contract for front-of-house.worked-at: where another module's record is worked, so that the
// on-shift and leading-shift facts can answer on it (0009). A bar outlet is worked at any performance
// in its venue; a booking at its own performances. Front of house calls no other module.

/** The performances named, or any performance at the venue. */
export type WorkScope = { performances: string[] } | { venueId: string }

export interface WorkedAt {
  /** The record type it answers for, such as `bar.outlet`. */
  type: string
  /** Where the record is worked. Null when it is not worked at a performance: the facts do not hold on it. Reads only. */
  where: (id: string) => Promise<WorkScope | null>
}
