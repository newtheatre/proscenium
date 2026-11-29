// PD-31: submit once; fixes the snapshot, makes action notes into tasks and, by the setting, sends it round.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePerformance } from '../../../../../show-reports'
import { submitInput, submitReport } from '../../../../../show-report-submit'

export default defineRoute({
  ability: 'productions.report.submit',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: submitInput,
}, async (_event, { actor, input, record, unit }) => submitReport(unit.view(), actor, await requirePerformance(record!.id), input))
