// The fixture's target: a crew job, offered to a crew's planners only, which records each slot it is given.
import type { AvailabilityTarget, TargetSlot } from '#modules/availability'
import { crews } from '../availability.group/crews'

export const jobs: TargetSlot[] = []

export default {
  label: 'Crew job',
  offered: async (actor, { groupIds }) => groupIds.length > 0 && groupIds.every(id => !!crews.get(id)?.planners.includes(actor.accountId ?? '')),
  open: async (_unit, _actor, slot) => {
    jobs.push(slot)
    return { ref: ['crews.job', `job${jobs.length}`] as const, link: `/crews/jobs/job${jobs.length}` }
  },
} satisfies AvailabilityTarget
