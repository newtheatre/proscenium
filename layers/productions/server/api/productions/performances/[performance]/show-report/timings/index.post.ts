// PD-28 and PD-30: a tapped or typed moment of the performance.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePerformance } from '../../../../../../show-reports'
import { recordTiming, timingInput } from '../../../../../../show-report-writes'

export default defineRoute({
  ability: 'productions.report.write',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: timingInput,
}, async (_event, { actor, input, record, unit }) => ({ id: await recordTiming(unit.view(), actor, await requirePerformance(record!.id), input) }))
