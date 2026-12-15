// To availability.target (AV-17): a time found for one course's waiting list becomes an unpublished session
// of that course, for its session managers. Nobody holds a place on it until staff publish it and add places.
import { can } from '#kit'
import type { Actor, UnitView } from '#kit'
import { createSession } from '../../sessions'

const PREFIX = 'training.course-waiting:'
interface Slot { from: number, to: number, groupIds: string[], title: string | null }

/** The one course every group is the waiting list of, or null. */
function courseOf(groupIds: string[]): string | null {
  if (!groupIds.length || !groupIds.every(g => g.startsWith(PREFIX))) return null
  const ids = new Set(groupIds.map(g => g.slice(PREFIX.length)))
  return ids.size === 1 ? [...ids][0]! : null
}

export default {
  label: 'Training session',
  async offered(actor: Actor, slot: Pick<Slot, 'groupIds'>) {
    const courseId = courseOf(slot.groupIds)
    return !!courseId && (await can(actor, 'training.session.manage', ['training.course', courseId])).allowed
  },
  async open(unit: UnitView, actor: Actor, slot: Slot) {
    const id = await createSession(unit, actor, courseOf(slot.groupIds)!, { title: slot.title, startsAt: slot.from, endsAt: slot.to })
    return { ref: ['training.session', id] as const, link: `/console/training/sessions/${id}` }
  },
}
