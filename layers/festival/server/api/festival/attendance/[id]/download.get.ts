// C6's download: the attendance tables as CSV, one line per row of each, audited (FE-23).
import { getRouterParam } from 'nuxt/server'
import { defineRoute, wordsFrom } from '#kit'
import { toCsv } from '#kit/list-declaration'
import catalogue from '../../../../../i18n/en-GB.json'
import { attendanceOf } from '../../../../attendance'
import { festivalById } from '../../../../festivals'
import { BREAKDOWNS } from '../../../../../shared/attendance'

const say = wordsFrom(catalogue)
const COLUMNS = [
  { key: 'by', label: say('festival.attendance.csv.by') },
  { key: 'label', label: say('festival.attendance.csv.name') },
  { key: 'admitted', label: say('festival.attendance.admitted') },
  { key: 'countedIn', label: say('festival.attendance.counted-in') },
  { key: 'stars', label: say('festival.attendance.stars') },
]

export default defineRoute({ ability: 'festival.attendance.view', rateLimit: 'export' }, async (event, { unit }) => {
  const view = await attendanceOf(await festivalById(getRouterParam(event, 'id', { decode: true })))
  const rows = [...BREAKDOWNS.flatMap(by => view.tables[by].map(r => ({ ...r, by: say(`festival.attendance.by.${by}`) }))), { ...view.total, by: view.total.label }]
  unit.audit({ action: 'export', record: ['festival.festival', view.festivalId], detail: { rows: rows.length } })
  event.res.headers.set('content-type', 'text/csv; charset=utf-8')
  event.res.headers.set('content-disposition', `attachment; filename="attendance-${view.festivalId}.csv"`)
  return toCsv(rows, COLUMNS)
})
