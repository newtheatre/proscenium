// N4, N7: a placed performance rescheduled, moved or cancelled in core, or its line-up changed. Its placements are stamped
// as changed, and the plan's notices are gathered from now when its plan is published and sending is automatic.
import { defineListener, first, nowMs, useSetting } from '#kit'

export default defineListener(async (event, unit) => {
  const performanceId = String(event.payload.performanceId)
  const placed = await first<{ entryId: string, planId: string, state: string }>(`SELECT pl.entry_id AS entryId, e.plan_id AS planId, p.state
    FROM programme_planning_placements pl JOIN programme_planning_entries e ON e.id = pl.entry_id JOIN programme_planning_plans p ON p.id = e.plan_id
    WHERE pl.performance_id = ?`, performanceId)
  if (!placed) return
  unit.add({ sql: 'UPDATE programme_planning_placements SET updated_at = ? WHERE performance_id = ?', params: [nowMs(), performanceId] })
  unit.audit({ action: 'update', record: ['programme-planning.entry', placed.entryId], detail: { changed: true } })
  if (placed.state !== 'published' || await useSetting('programme-planning.notices.send') === 'manual') return
  const gather = Number(await useSetting('programme-planning.notices.gather'))
  unit.enqueue('programme-planning.send-slot-notices', { planId: placed.planId }, { delay: gather, dedupeKey: placed.planId })
})
