// My plan (part 4, PL-1 to PL-8): where a signed-out plan is kept, and which starred events clash.
import type { TimetableEntry } from './timetable'

export const PLAN_SOURCES = ['star', 'device'] as const
export type PlanSource = typeof PLAN_SOURCES[number]

/** PL-2: the browser's copy of a signed-out plan, a list of performance ids, one per festival. */
export const devicePlanKey = (festivalId: string) => `festival-plan-${festivalId}`

export type Clashable = Pick<TimetableEntry, 'id' | 'startsAt' | 'endsAt' | 'dropIn' | 'cancelled' | 'venueId'>

/**
 * PL-3: two timed events clash when they overlap, or when they are in different venues and the gap
 * between them is shorter than the travel time. Drop-in and cancelled events never clash.
 */
export function clashesOf(entries: readonly Clashable[], travelMs: number): { with: Map<string, string[]>, pairs: number } {
  const timed = entries.filter(e => !e.dropIn && !e.cancelled).sort((a, b) => a.startsAt - b.startsAt)
  const found = new Map<string, string[]>()
  const note = (a: string, b: string) => found.set(a, [...(found.get(a) ?? []), b])
  let pairs = 0
  timed.forEach((a, i) => {
    for (const b of timed.slice(i + 1)) {
      if (b.startsAt >= a.endsAt + travelMs) break
      if (b.startsAt >= a.endsAt && a.venueId === b.venueId) continue
      note(a.id, b.id)
      note(b.id, a.id)
      pairs++
    }
  })
  return { with: found, pairs }
}

/** A1: one festival's plan on My plan, every festival. `toCome` counts starred events not yet ended or cancelled. */
export interface MyPlan {
  festivalId: string
  slug: string
  name: string
  state: 'announced' | 'archived'
  firstDay: string | null
  lastDay: string | null
  events: number
  toCome: number
  next: { title: string, startsAt: number } | null
}
