import type { AllocationRow } from '../../shared/views'

/**
 * CO-52: where a performance's guest names stand, from the deadline itself: the stored state turns closed
 * only when the deadline task next runs, while naming is refused from the deadline on.
 */
export function guestPhase(a: Pick<AllocationRow, 'state' | 'namesDueAt'>, now: number): 'due' | 'passed' | 'released' {
  if (a.state === 'released') return 'released'
  return a.state === 'open' && a.namesDueAt > now ? 'due' : 'passed'
}
