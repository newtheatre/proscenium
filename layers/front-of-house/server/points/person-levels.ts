// Contract for front-of-house.person-levels (FH-48): how available volunteers said they are, for the
// rota grid's dots and Add a person. Availability gives it; without it, no levels show.
import type { Actor } from '#kit'

export type PersonLevel = 'free' | 'maybe' | 'busy' | 'unknown'

export interface PersonLevelBlock { accountId: string, from: number, to: number, level: PersonLevel }

export interface PersonLevels {
  /**
   * Blocks covering `from` to `to` for each person the viewer may plan for; the rest are left out
   * and counted in `hidden`. At most 200 people and 62 days in one read; more refuses.
   */
  levels: (accountIds: string[], from: number, to: number, viewer: Actor) => Promise<{ blocks: PersonLevelBlock[], hidden: number }>
}
