// A performance on a day the theatre, its venue or its space is closed to performances, so the
// programme calendar can mark the clash where it sits (C-13).

export interface ClosureSpan { venueId: string | null, spaceId: string | null, allDay: boolean, blocksPerformances: boolean, startsAt: number, endsAt: number, firstDay: string, lastDay: string }
export interface PlacedPerformance { venueId: string, spaceId: string, operatingDay: string, startsAt: number, endsAt: number, state: string }

const covers = (c: ClosureSpan, p: PlacedPerformance) => c.allDay
  ? c.firstDay <= p.operatingDay && p.operatingDay <= c.lastDay
  : c.startsAt < p.endsAt && p.startsAt < c.endsAt
const reaches = (c: ClosureSpan, p: PlacedPerformance) => c.spaceId ? c.spaceId === p.spaceId : !c.venueId || c.venueId === p.venueId

/** Whether a performance that still plays falls in a closure that blocks performances, where and when it plays. */
export function onClosedDay(p: PlacedPerformance, closures: readonly ClosureSpan[]): boolean {
  return p.state !== 'cancelled' && closures.some(c => c.blocksPerformances && reaches(c, p) && covers(c, p))
}
