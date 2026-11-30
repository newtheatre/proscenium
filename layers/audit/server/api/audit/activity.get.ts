// The audit log (Foundations part 5, Admin > Audit): every change the kit recorded, newest first,
// filtered by person, module, what did it and when. Search finds a change by the route, job or
// ability behind it. Reading the log is itself audited, since core.audit.view is audited on read.
import { count } from 'drizzle-orm'
import { getQuery } from 'nuxt/server'
import { defineRoute, useDb } from '#kit'
import { auditUnits } from '#modules/core'
import { describeUnits, readActivity } from '../../activity'

export default defineRoute({ ability: 'core.audit.view', rateLimit: 'default' }, async (event) => {
  const { read, where, ignoredWords, searchTooShort } = await readActivity(getQuery(event))
  const db = useDb()
  const units = await db.select().from(auditUnits).where(where).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(auditUnits).where(where) as [{ n: number }]
  return { rows: await describeUnits(units), total, dropped: read.dropped, ignoredWords, searchTooShort }
})
