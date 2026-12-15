// Screen 5: the entries list's binding. The route always narrows to one plan, so a sort scans at
// most that plan's entries. The search reads the entry's own title, not a production's retitling.
import { sql } from 'drizzle-orm'
import { defineListSource } from '#kit'
import { entries } from '../db/schema'
import { entriesList } from '../../shared/lists'
import { STANDING } from '../standing'
import { stageKindSql, stageNameSql } from '../call-stage'

/** Live placements of the entry: drafts and scheduled, not cancelled (W9). */
export const placedCount = sql`(SELECT count(*) FROM programme_planning_placements pl JOIN core_performances cp ON cp.id = pl.performance_id
  WHERE pl.entry_id = ${entries.id} AND cp.state <> 'cancelled' AND ${sql.raw(STANDING)})`

const REF = 'programme_planning_entries.source_ref'
/** PP-36: where a call's entry is in its form's stages, by name and by kind. */
export const stageName = sql.raw(stageNameSql(REF))
export const stageKind = sql.raw(stageKindSql(REF))

const among = (ids: readonly string[]) => sql`(SELECT value FROM json_each(${JSON.stringify(ids)}))`

/** In a collection itself, or through its production's place in one. */
const inCollections = (ids: string[]) => sql`(EXISTS (SELECT 1 FROM json_each(${entries.collectionIds}) c WHERE c.value IN ${among(ids)})
  OR EXISTS (SELECT 1 FROM core_collection_productions m WHERE m.production_id = ${entries.productionId} AND m.collection_id IN ${among(ids)}))`

/** The list bound with the entries that have warnings, which only a read of the board's occupancy can say. */
export const entriesSource = (warned: readonly string[] = []) => defineListSource(entriesList, {
  table: entries,
  filters: {
    state: { column: 'state' },
    source: { column: 'source' },
    kind: { column: 'kind' },
    placed: { where: (value: string) => value === 'short' ? sql`${placedCount} < ${entries.performancesWanted}` : sql`${placedCount} >= ${entries.performancesWanted}` },
    warnings: { where: (value: boolean) => value ? sql`${entries.id} IN ${among(warned)}` : sql`${entries.id} NOT IN ${among(warned)}` },
    collection: { where: inCollections },
    waiting: { where: (value: boolean) => value ? sql`${stageKind} = 'returned'` : sql`coalesce(${stageKind}, '') <> 'returned'` },
  },
  sorts: {
    title: { columns: ['title'], bounded: 2000 }, // not-policy: the most entries one plan holds in practice
    added: { columns: ['createdAt'], bounded: 2000 }, // not-policy: as above
  },
  search: { title: 'title', state: false, stage: false, kind: false, source: false, placed: false, added: false },
})

export default entriesSource()
