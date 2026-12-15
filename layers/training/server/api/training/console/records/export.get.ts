// K5 as a CSV file: the view being looked at, every page of it, up to the list's deepest row. Audited as an export.
import { getQuery, setResponseHeader } from 'h3'
import { defineRoute, LIST_MAX_DEPTH, localDate, readListQuery } from '#kit'
import { ANONYMOUS_ACCOUNT_NAME, isAnonymousAccount } from '#kit/db'
import { recordRows, toCsv } from '../../../../console-people'
import { personSearch, typedOf } from '../../../../people-search'
import source from '../../../../lists/records'

export default defineRoute({ ability: 'training.record.export', rateLimit: 'export' }, async (event, { actor, unit }) => {
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const { format: _format, page: _page, size: _size, ...filters } = query
  const read = await readListQuery({ ...filters, q: undefined }, source)
  const { found } = await personSearch(unit.view(), actor, typedOf(query))
  const { rows, total } = await recordRows({ ...read, limit: LIST_MAX_DEPTH, offset: 0 }, found)
  unit.audit({ action: 'export', ability: 'training.record.export', detail: { list: 'training.records', rows: rows.length, total } })
  const lines = []
  for (const r of rows) lines.push([isAnonymousAccount(r.personId) ? ANONYMOUS_ACCOUNT_NAME : r.name, r.courseTitle, r.standing, await localDate(r.awardedAt), r.expiresAt === null ? null : await localDate(r.expiresAt)])
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', 'attachment; filename="training-records.csv"')
  return toCsv([['Person', 'Course', 'Standing', 'Awarded', 'Expires'], ...lines])
})
