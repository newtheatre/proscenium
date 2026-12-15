// Contract for core.on-shift-bar (UI-05): the bar across public and members' pages while the person
// asking is on shift. The words are a translation key with values; `until` ends the bar and Tonight together.
import type { Actor } from '#kit'

export interface OnShiftBar {
  performanceId: string
  /** What the person is doing, by translation key: "You're on shift: Steward for Hamlet". */
  label: string
  params?: Record<string, string>
  /** The first moment, in UTC milliseconds, the person is no longer on shift. */
  until: number
  /** Their part of Tonight for that performance. */
  to: string
}

export interface OnShiftBarSource {
  /** The person's shift with its window open now, or null. */
  bar: (actor: Actor) => Promise<OnShiftBar | null>
}
