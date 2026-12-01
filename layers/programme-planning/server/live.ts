// P8: other open boards are told when the plan changes. A board joins the plan's own realtime room
// with a pass from `GET .../board/live`; every write that raises the plan's version tells the room once it commits.
import { nowMs } from '#kit'
import type { UnitView } from '#kit'
import { publish, realtimeAvailable, signGrant } from '#kit/realtime'

export const BOARD_CHANNEL = 'programme-planning.board'
const PASS_LIFE = 12 * 3_600_000 // not-policy: a day's work at the board; the page asks again once it lapses
const planRoom = (planId: string) => `programme-planning.plan:${planId}`

/** Tells the plan's open boards to read again, once the unit has committed. */
export function tellBoards(unit: UnitView, planId: string): void {
  unit.afterCommit(() => publish(planRoom(planId), BOARD_CHANNEL))
}

/** A pass to the plan's room for someone who may view it, or null where the Worker cannot push. */
export async function boardPass(planId: string, accountId: string): Promise<string | null> {
  if (!realtimeAvailable()) return null
  return signGrant({ room: planRoom(planId), accountId, expires: nowMs() + PASS_LIFE })
}
