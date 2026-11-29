// PD-32: send a submitted report round by hand, when the setting does not do it on submit.
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePerformance, requireReport } from '../../../../../show-reports'
import { distribute } from '../../../../../show-report-submit'

export default defineRoute({
  ability: 'productions.report.submit',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => ({ sentTo: await distribute(unit.view(), await requireReport(record!.id), await requirePerformance(record!.id)) }))
