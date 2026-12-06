// A copy's CSV, audited as an export (REP-09).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { runCsv } from '../../../../runs'

export default defineRoute({ ability: 'reports.run.export', rateLimit: 'export' }, async (event, { actor, unit }) => {
  const { name, bytes } = await runCsv(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!)
  event.res.headers.set('content-type', 'text/csv; charset=utf-8')
  event.res.headers.set('content-disposition', `attachment; filename="${name}"`)
  return bytes
})
