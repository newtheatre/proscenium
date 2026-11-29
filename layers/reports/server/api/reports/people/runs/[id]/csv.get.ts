// A people copy's CSV (REP-45, P4): made now from its rows and today's names, never stored.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { peopleCsv } from '../../../../../people'

export default defineRoute({ ability: 'reports.people.export', rateLimit: 'export' }, async (event, { actor, unit }) => {
  const { name, text } = await peopleCsv(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!)
  event.res.headers.set('content-type', 'text/csv; charset=utf-8')
  event.res.headers.set('content-disposition', `attachment; filename="${name}"`)
  event.res.headers.set('cache-control', 'no-store')
  return text
})
