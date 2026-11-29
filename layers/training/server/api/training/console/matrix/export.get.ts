// K7 as a CSV file: every person the filters choose, a column per competency. Audited as an export.
import { setResponseHeader } from 'h3'
import { defineRoute, LIST_MAX_DEPTH } from '#kit'
import { matrix, toCsv } from '../../../../console-people'
import { matrixQuery } from '../../../../inputs'
import { personSearch } from '../../../../people-search'

const WORDS = { 'held': 'Held', 'expiring': 'Expires soon', 'lapsed': 'Lapsed', 'not-held': 'Not held' } as const

export default defineRoute({ ability: 'training.record.export', rateLimit: 'export', input: matrixQuery }, async (event, { input, actor, unit }) => {
  const { found } = await personSearch(unit.view(), actor, (input.q ?? '').trim())
  const { columns, rows, total } = await matrix({ found, competencyId: input.competency, withinDays: input.within ? Number(input.within) : undefined, limit: LIST_MAX_DEPTH, offset: 0 })
  unit.audit({ action: 'export', ability: 'training.record.export', detail: { list: 'training.matrix', rows: rows.length, total } })
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', 'attachment; filename="training-matrix.csv"')
  return toCsv([['Person', ...columns.map(c => c.title)], ...rows.map(r => [r.name, ...columns.map(c => WORDS[r.cells[c.id]!])])])
})
