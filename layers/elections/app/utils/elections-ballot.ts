// How each contest on a ballot paper is marked (B4), shared by the paper and its review.
import type { PaperContest } from '../../shared/views'

export type BallotKind = 'ranked' | 'marks' | 'motion'

/** How a contest is marked: an order for STV, ticks for plurality and approval, one answer for a motion. */
export function ballotKind(c: PaperContest): BallotKind {
  if (c.kind === 'motion') return 'motion'
  return c.method === 'stv' ? 'ranked' : 'marks'
}

/** The most ticks a marks contest takes: the seats for plurality, any number for approval. */
export const marksAllowed = (c: PaperContest) => c.method === 'plurality' ? c.seats : c.options.length
