// An election's timetable as steps (part 3, the election): which have passed for its state, and when
// each falls. Pure, so the console and the public page draw the same timeline.
import type { ElectionState } from '../../shared/elections'

export type TimetableStepId = 'notice' | 'nominations-open' | 'nominations-close' | 'voting-opens' | 'voting-closes' | 'declared'
export interface TimetableTimes { state: ElectionState, noticeAt?: number | null, nominationsOpenAt: number | null, nominationsCloseAt: number | null, votingOpensAt: number, votingClosesAt: number }
export interface TimetableStep { id: TimetableStepId, at: number | null }

/** How many steps an election in this state has passed; a cancelled one stays where it was drawn. */
const PASSED: Record<ElectionState, TimetableStepId | null> = {
  draft: null, scheduled: 'notice', nominations: 'nominations-open', candidates: 'nominations-close', voting: 'voting-opens',
  closed: 'voting-closes', declared: 'declared', final: 'declared', cancelled: null,
}

export function timetableSteps(e: TimetableTimes): TimetableStep[] {
  const steps: TimetableStep[] = [{ id: 'notice', at: e.noticeAt ?? null }]
  if (e.nominationsOpenAt !== null) steps.push({ id: 'nominations-open', at: e.nominationsOpenAt }, { id: 'nominations-close', at: e.nominationsCloseAt })
  steps.push({ id: 'voting-opens', at: e.votingOpensAt }, { id: 'voting-closes', at: e.votingClosesAt }, { id: 'declared', at: null })
  return steps
}

/** The index of the step the election is at now: the first not yet passed. */
export function currentStep(e: TimetableTimes, steps: TimetableStep[]): number {
  const passed = PASSED[e.state]
  if (passed === null) return 0
  const at = steps.findIndex(s => s.id === passed)
  return at === -1 ? steps.findIndex(s => s.id === 'voting-opens') : Math.min(at + 1, steps.length - 1)
}
