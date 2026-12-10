// The audit log as CSV (Foundations part 5, core.audit.export, here audit.log.export): the rows the
// list's address selects, one line for each audit entry of each change, times in UTC as ISO 8601.
import { count } from 'drizzle-orm'
import { getQuery, setResponseHeader } from 'h3'
import { defineRoute, refuse, useDb } from '#kit'
import { toCsv } from '#kit/list-declaration'
import { auditUnits } from '#modules/core'
import { describeUnits, readActivity } from '../../activity'

const MOST_ROWS = 10_000 // not-policy: PageList's export ceiling
const COLUMNS = [
  { key: 'at', label: 'When (UTC)' }, { key: 'change', label: 'Change' }, { key: 'who', label: 'Who' }, { key: 'actorKind', label: 'Actor kind' },
  { key: 'sourceKind', label: 'Done by' }, { key: 'source', label: 'Source' }, { key: 'module', label: 'Module' }, { key: 'ability', label: 'Ability' },
  { key: 'allowedBy', label: 'Allowed by' }, { key: 'action', label: 'Action' }, { key: 'recordType', label: 'Record type' }, { key: 'recordId', label: 'Record' },
  { key: 'writes', label: 'Tables written' }, { key: 'cause', label: 'Caused by' },
] as const

export default defineRoute({ ability: 'audit.log.export', fresh: true, rateLimit: 'export' }, async (event) => {
  const { read, where } = await readActivity(getQuery(event), { whole: true })
  const db = useDb()
  const [{ n }] = await db.select({ n: count() }).from(auditUnits).where(where) as [{ n: number }]
  if (n > MOST_ROWS) return refuse('audit.export.too-many', `Those filters select ${n} changes, more than one export takes.`, { status: 422, remedy: 'Narrow the dates or filters and export in parts.' })
  const units = await db.select().from(auditUnits).where(where).orderBy(...read.orderBy()).limit(MOST_ROWS)
  const rows = (await describeUnits(units)).flatMap((c) => {
    const common = {
      at: new Date(c.at).toISOString(), change: c.id, who: c.who?.name ?? '', actorKind: c.actorKind, sourceKind: c.sourceKind, source: c.source ?? '',
      module: c.moduleId ?? '', ability: c.ability ?? '', allowedBy: c.allowedBy ?? '', writes: c.writes.map(w => `${w.table}:${w.verbs}`).join(' '), cause: c.originId ?? '',
    }
    return c.entries.length ? c.entries.map(e => ({ ...common, action: e.action, recordType: e.recordType ?? '', recordId: e.recordId ?? '' })) : [{ ...common, action: '', recordType: '', recordId: '' }]
  })
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', 'attachment; filename="audit-log.csv"')
  return toCsv(rows, COLUMNS)
})
