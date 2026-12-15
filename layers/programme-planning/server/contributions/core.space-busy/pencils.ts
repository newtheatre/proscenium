// P1: pencils take a space only tentatively, so each yields: Spaces' calendar, Rehearsals' planner and
// core see "Pencilled" and are never stopped by it. A line-up pencil takes no space: its host does. The entry's title shows only to those who may see entries.
import { all, can } from '#kit'
import type { SpaceBusy, SpaceBusyItem } from '#modules/core'

export default {
  async busy({ spaceIds, from, to }, actor) {
    if (!spaceIds.length) return []
    const rows = await all<{ id: string, space_id: string, starts_at: number, ends_at: number, title: string, plan_id: string }>(
      `SELECT c.id, c.space_id, c.starts_at, c.ends_at, e.title, e.plan_id FROM programme_planning_pencils c JOIN programme_planning_entries e ON e.id = c.entry_id
        WHERE c.space_id IN (SELECT value FROM json_each(?)) AND c.starts_at < ? AND c.ends_at > ? AND e.state = 'candidate' AND c.line_up_of IS NULL
        ORDER BY c.starts_at, c.id`, JSON.stringify(spaceIds.slice(0, 30)), to, from) // not-policy: the point's limit of spaces
    const sees = new Map<string, boolean>()
    const out: SpaceBusyItem[] = []
    for (const r of rows) {
      if (actor && !sees.has(r.plan_id)) sees.set(r.plan_id, (await can(actor, 'programme-planning.entry.view', ['programme-planning.plan', r.plan_id])).allowed)
      out.push({ spaceId: r.space_id, kind: 'pencil', from: r.starts_at, to: r.ends_at, yields: true, record: { type: 'programme-planning.pencil', id: r.id }, label: sees.get(r.plan_id) ? r.title : null })
    }
    return out
  },
} satisfies SpaceBusy
