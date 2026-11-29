// S6, S18 and S20: a performance's show report as it now reads, with what submitting still needs.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { showReportView } from '../../../../../show-reports'

export default defineRoute({
  ability: 'productions.report.view',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => showReportView(actor, record!.id))
