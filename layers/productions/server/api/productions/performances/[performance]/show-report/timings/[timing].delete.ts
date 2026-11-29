// A moment recorded by mistake, taken off the draft.
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { removeTiming } from '../../../../../../show-report-writes'

export default defineRoute({
  ability: 'productions.report.write',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  await removeTiming(unit.view(), record!.id, getRouterParam(event, 'timing', { decode: true }) ?? '')
  return { ok: true }
})
