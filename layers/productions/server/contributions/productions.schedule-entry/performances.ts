// The production's own performances on its schedule (part 4): from core, cancelled ones included and
// said to be cancelled, by the show day they fall on.
import { listPerformances } from '#modules/core'
import type { ScheduleSource } from '../../points/schedule-entry'

export default {
  label: 'productions.schedule.sources.performances',
  ability: 'productions.task.view',
  async read(productionId, from, to) {
    return (await listPerformances({ productionId }))
      .filter(p => p.operatingDay >= from && p.operatingDay <= to)
      .map(p => ({ at: p.startsAt, endsAt: p.endsAt, title: p.label ?? '', kind: p.state === 'cancelled' ? 'performance-cancelled' : 'performance' }))
  },
} satisfies ScheduleSource
