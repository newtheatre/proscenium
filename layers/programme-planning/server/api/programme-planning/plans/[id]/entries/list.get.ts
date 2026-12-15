// Screen 5: a plan's entries as a list, with state, kind, where each came from and placed against wanted.
// Asked for warnings, it works out which entries' drafts have any first, as the publish review does.
import { and, count, eq, sql } from 'drizzle-orm'
import { getQuery, getRouterParam } from 'h3'
import { defineRoute, readListQuery, useDb } from '#kit'
import type { Actor } from '#kit'
import { entries } from '../../../../../db/schema'
import { entriesSource, placedCount, stageKind, stageName } from '../../../../../lists/entries'
import { requirePlan } from '../../../../../plans'
import { reviewOf } from '../../../../../publish'
import { asksAttention } from '../../../../../../shared/warnings'

/** The entries with a draft that will not publish or asks for a look (W1 to W11). */
async function warnedIn(planId: string, actor: Actor): Promise<string[]> {
  const { drafts } = await reviewOf(await requirePlan(planId), actor)
  return [...new Set(drafts.filter(d => d.warnings.some(w => w.hard || asksAttention(w))).map(d => d.entryId))]
}

export default defineRoute({
  ability: 'programme-planning.entry.view',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { actor, record }) => {
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const read = await readListQuery(query, entriesSource(query.warnings ? await warnedIn(record!.id, actor) : []))
  const where = and(eq(entries.planId, record!.id), read.where())
  const db = useDb()
  const found = await db.select({
    id: entries.id,
    title: sql<string>`coalesce((SELECT p.title FROM core_productions p WHERE p.id = ${entries.productionId}), ${entries.title})`,
    state: entries.state, stage: sql<string | null>`${stageName}`, stageKind: sql<string | null>`${stageKind}`, kind: entries.kind, source: entries.source, wanted: entries.performancesWanted, placed: sql<number>`${placedCount}`, added: entries.createdAt,
  }).from(entries).where(where).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(entries).where(where) as [{ n: number }]
  return { rows: found, total, dropped: read.dropped }
})
