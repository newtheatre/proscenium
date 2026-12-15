// To availability.target (AV-29, F9): a time found for one body becomes a draft meeting of it, for whoever
// runs its meetings, replacing Availability's own arranged meeting there. Written without Availability's types.
import type { Actor, UnitView } from '#kit'
import { requireBody } from '../../bodies'
import { createMeeting } from '../../meetings/write'
import { mayManage } from '../../meetings/rows'

const PREFIX = 'governance.body:'
const bodies = (groupIds: string[]) => groupIds.every(g => g.startsWith(PREFIX)) ? [...new Set(groupIds.map(g => g.slice(PREFIX.length)))] : []
interface Slot { from: number, to: number, groupIds: string[], title: string | null }

/** The one body every group names, or null. */
const bodyOf = (groupIds: string[]) => {
  const ids = bodies(groupIds)
  return ids.length === 1 ? ids[0]! : null
}

export default {
  label: 'Committee meeting',
  async offered(actor: Actor, slot: Pick<Slot, 'groupIds'>) {
    const id = bodyOf(slot.groupIds)
    return !!id && mayManage(actor, id)
  },
  async open(unit: UnitView, actor: Actor, slot: Slot) {
    const body = await requireBody(bodyOf(slot.groupIds)!)
    const id = await createMeeting(unit, actor, { bodyId: body.id, kind: 'ordinary', title: slot.title ?? `${body.name} meeting`, startsAt: slot.from, endsAt: slot.to, spaceId: null, place: null, onlineLink: null })
    return { ref: ['governance.meeting', id] as const, link: `/console/governance/meetings/${id}` }
  },
  replacesMeeting: (groupIds: string[]) => groupIds.length > 0 && bodies(groupIds).length > 0,
}
