// PL-5: one chunk of a performance's planners told, then the next chunk queued. Safe to repeat.
import { defineJob } from '#kit'
import { tellPlanners, type PlanChange } from '../notices'

export default defineJob<{ performanceId: string, change: PlanChange, after?: string }>(async (payload, unit) => {
  const next = await tellPlanners(unit, payload)
  if (next) unit.enqueue('festival.tell-planners', { ...payload, after: next })
})
