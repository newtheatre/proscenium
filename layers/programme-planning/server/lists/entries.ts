// Screen 5: the entries list's binding. The route always narrows to one plan, so a sort scans at
// most that plan's entries. The search reads the entry's own title, not a production's retitling.
import { sql } from 'drizzle-orm'
import { defineListSource } from '#kit'
import { entries } from '../db/schema'
import { entriesList } from '../../shared/lists'

/** Live placements of the entry: drafts and scheduled, not cancelled (W9). */
export const placedCount = sql`(SELECT count(*) FROM programme_planning_placements pl JOIN core_performances cp ON cp.id = pl.performance_id
  WHERE pl.entry_id = ${entries.id} AND cp.state <> 'cancelled')`

export default defineListSource(entriesList, {
  table: entries,
  filters: {
    state: { column: 'state' },
    source: { column: 'source' },
    kind: { column: 'kind' },
    placed: { where: (value: string) => value === 'short' ? sql`${placedCount} < ${entries.performancesWanted}` : sql`${placedCount} >= ${entries.performancesWanted}` },
  },
  sorts: {
    title: { columns: ['title'], bounded: 2000 }, // not-policy: the most entries one plan holds in practice
    added: { columns: ['createdAt'], bounded: 2000 }, // not-policy: as above
  },
  search: { title: 'title', state: false, kind: false, source: false, placed: false, added: false },
})
