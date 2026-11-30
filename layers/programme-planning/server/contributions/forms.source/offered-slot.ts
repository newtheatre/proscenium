// PP-17: offered slots as a forms.source, so a call can ask which slots a proposer would like. The
// search has no season to go on, so it offers every open plan's slots still to come, named with their season.
import { all, today } from '#kit'

const LIMIT = 20 // not-policy: the point's short list

export default {
  key: 'programme-planning.offered-slot',
  label: 'programme-planning.forms.source.offered-slot',
  allowed: async () => true,
  async search(text: string) {
    return all<{ id: string, label: string, detail: string }>(`SELECT o.id, o.label || ' · ' || sp.name AS label, s.name AS detail
      FROM programme_planning_offered_slots o JOIN programme_planning_plans p ON p.id = o.plan_id JOIN core_seasons s ON s.id = p.season_id JOIN core_spaces sp ON sp.id = o.space_id
      WHERE p.state <> 'closed' AND o.last_day >= ?1 AND (o.label LIKE '%' || ?2 || '%' OR s.name LIKE '%' || ?2 || '%')
      ORDER BY o.first_day, o.sort, o.id LIMIT ${LIMIT}`, await today(), text.trim().replace(/[%_]/g, ''))
  },
  async labels(ids: string[]) {
    const rows = await all<{ id: string, label: string }>(`SELECT o.id, o.label || ' · ' || sp.name AS label FROM programme_planning_offered_slots o JOIN core_spaces sp ON sp.id = o.space_id
      WHERE o.id IN (SELECT value FROM json_each(?))`, JSON.stringify(ids))
    return Object.fromEntries(rows.map(r => [r.id, r.label]))
  },
}
