// Screen 5: a plan's entries as a list, with state, kind, where each came from and placed against wanted.
import { and, count, eq, sql } from 'drizzle-orm'
import { getQuery, getRouterParam } from 'nuxt/server'
import { defineRoute, readListQuery, useDb } from '#kit'
import { entries } from '../../../../../db/schema'
import source, { placedCount } from '../../../../../lists/entries'

export default defineRoute({
  ability: 'programme-planning.entry.view',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { record }) => {
  const read = await readListQuery(getQuery(event) as Record<string, string | string[] | undefined>, source)
  const where = and(eq(entries.planId, record!.id), read.where())
  const db = useDb()
  const found = await db.select({
    id: entries.id,
    title: sql<string>`coalesce((SELECT p.title FROM core_productions p WHERE p.id = ${entries.productionId}), ${entries.title})`,
    state: entries.state, kind: entries.kind, source: entries.source, wanted: entries.performancesWanted, placed: sql<number>`${placedCount}`, added: entries.createdAt,
  }).from(entries).where(where).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(entries).where(where) as [{ n: number }]
  return { rows: found, total, dropped: read.dropped }
})
