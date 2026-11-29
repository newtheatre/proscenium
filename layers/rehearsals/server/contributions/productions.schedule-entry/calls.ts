// To productions.schedule-entry (part 4, RH-39): the production's published and done calls on its
// timeline, for whoever reads its rehearsals; drafts and cancelled calls stay in the planner.
import { all } from '#kit'
import type { ScheduleSource } from '#modules/productions'
import { boundsOf } from '../../sheets'

export default {
  label: 'rehearsals.schedule-entry.calls',
  ability: 'rehearsals.schedule.read',
  async read(productionId, from, to) {
    const window = await boundsOf({ coversFrom: from, coversTo: to })
    const rows = await all<{ id: string, title: string | null, kind: string, starts_at: number, ends_at: number }>(
      `SELECT c.id, c.title, t.label AS kind, c.starts_at, c.ends_at FROM rehearsals_calls c JOIN core_terms t ON t.id = c.kind_term_id
        WHERE c.production_id = ? AND c.state IN ('published', 'done') AND c.starts_at >= ? AND c.starts_at < ? ORDER BY c.starts_at, c.id`, productionId, window.from, window.to)
    return rows.map(r => ({ at: r.starts_at, endsAt: r.ends_at, title: r.title ? `${r.kind}: ${r.title}` : r.kind, kind: 'rehearsal' }))
  },
} satisfies ScheduleSource
