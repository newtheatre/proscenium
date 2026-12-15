// PL-5: a starred performance rescheduled, moved or cancelled; its planners are told by a job.
import { defineListener } from '#kit'
import { CHANGES, type PlanChange } from '../notices'

export default defineListener(async (event, unit) => {
  const change = event.name.split('.').pop() as PlanChange
  if (CHANGES.includes(change)) unit.enqueue('festival.tell-planners', { performanceId: String(event.payload.performanceId), change })
})
