// Contract for availability.target (spec part 4, S10): something a found time can be turned into, such
// as a rehearsal call. The owner makes its own draft under its own rules; Availability only hands over.
import type { Actor, UnitView } from '#kit'

/** The slot being turned into something: its instants, the people found and the groups they came from. */
export interface TargetSlot {
  from: number
  to: number
  accountIds: string[]
  groupIds: string[]
  title: string | null
}

export interface AvailabilityTarget {
  label: string
  /** Whether this organiser may make one from this slot: the owner's own ability, on its own record. */
  offered: (actor: Actor, slot: Pick<TargetSlot, 'groupIds'>) => Promise<boolean>
  /** Makes the owner's draft in the caller's unit; `ref` is what it made, `link` opens it. */
  open: (unit: UnitView, actor: Actor, slot: TargetSlot) => Promise<{ ref: readonly [string, string], link: string }>
  /** F9: true when these groups' occasion is this target's alone, so Availability arranges no meeting of its own. */
  replacesMeeting?: (groupIds: string[]) => boolean
}
