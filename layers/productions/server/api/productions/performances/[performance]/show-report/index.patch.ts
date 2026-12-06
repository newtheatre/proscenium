// PD-28: the summary, about the show and not a person; the first write starts the report.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePerformance } from '../../../../../show-reports'
import { setSummary, summaryInput } from '../../../../../show-report-writes'

export default defineRoute({
  ability: 'productions.report.write',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'write',
  input: summaryInput,
}, async (_event, { actor, input, record, unit }) => {
  await setSummary(unit.view(), actor, await requirePerformance(record!.id), input)
  return { ok: true }
})
