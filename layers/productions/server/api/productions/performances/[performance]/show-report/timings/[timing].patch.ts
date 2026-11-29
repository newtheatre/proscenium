// A recorded time changed by hand, which makes it typed.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeTiming, timingPatch } from '../../../../../../show-report-writes'

export default defineRoute({
  ability: 'productions.report.write',
  record: event => ['core.performance', getRouterParam(event, 'performance')],
  rateLimit: 'write',
  input: timingPatch,
}, async (event, { actor, input, record, unit }) => {
  await changeTiming(unit.view(), actor, { performanceId: record!.id, timingId: getRouterParam(event, 'timing') ?? '' }, input)
  return { ok: true }
})
