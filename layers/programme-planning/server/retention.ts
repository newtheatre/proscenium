// PP-24 (part 2, retention): a declined or withdrawn entry goes, with everything that hangs off it,
// once `retention.unsuccessful` has passed since it was decided. The form response is forms' to keep.
import { sql } from 'drizzle-orm'
import { nowMs, useSetting } from '#kit'
import type { UnitView } from '#kit'

/** Deletes every unsuccessful entry decided before the retention period; children first, by one subquery. */
export async function sweepUnsuccessful(unit: UnitView): Promise<void> {
  const keep = (await useSetting('programme-planning.retention.unsuccessful') as number) * 1000 // not-policy: settings are seconds
  const old = sql`SELECT id FROM programme_planning_entries WHERE state IN ('declined', 'withdrawn') AND decided_at < ${nowMs() - keep}`
  for (const table of ['programme_planning_entry_windows', 'programme_planning_entry_needs', 'programme_planning_entry_people', 'programme_planning_company_moves', 'programme_planning_slot_choices', 'programme_planning_pencils', 'programme_planning_placements', 'programme_planning_notices'])
    unit.add(sql`DELETE FROM ${sql.raw(table)} WHERE entry_id IN (${old})`)
  unit.add(sql`DELETE FROM programme_planning_entries WHERE id IN (${old})`)
}
